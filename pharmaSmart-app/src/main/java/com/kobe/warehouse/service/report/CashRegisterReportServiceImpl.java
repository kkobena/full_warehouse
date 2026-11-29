package com.kobe.warehouse.service.report;

import com.kobe.warehouse.service.dto.report.CashMovementDTO;
import com.kobe.warehouse.service.dto.report.DailyCashRegisterReportDTO;
import jakarta.persistence.EntityManager;
import jakarta.persistence.Query;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class CashRegisterReportServiceImpl implements CashRegisterReportService {

    private final EntityManager entityManager;

    public CashRegisterReportServiceImpl(EntityManager entityManager) {
        this.entityManager = entityManager;
    }

    @Override
    @Cacheable(value = "cashRegisterReport", key = "#date.toString()")
    public List<DailyCashRegisterReportDTO> getDailyReport(LocalDate date) {
        return calculerRapports(date, date);
    }

    /**
     * Les caisses ouvertes sur la période, en deux requêtes quel que soit le nombre de jours et de caisses : les
     * caisses avec leurs totaux, puis la ventilation par mode de paiement de toutes ces caisses.
     */
    private List<DailyCashRegisterReportDTO> calculerRapports(LocalDate startDate, LocalDate endDate) {
        LocalDateTime debut = startDate.atStartOfDay();
        LocalDateTime fin = endDate.atTime(LocalTime.MAX);

        String sql = "SELECT " + "cr.id as cash_register_id, "
                + "CONCAT('Caisse ', cr.id) as caisse_libelle, "
                + "cr.begin_time as opening_date, "
                + "cr.end_time as closing_date, "
                + "cr.init_amount as opening_balance, "
                + "cr.final_amount as closing_balance, "
                + "cr.statut, "
                + "u.first_name || ' ' || u.last_name as user_name, "
                + "COALESCE(SUM(cri.amount), 0) as total_sales, "
                +
                // Le nombre de ventes passe par une sous-requête corrélée, et non par une jointure :
                // jointe ici, la table des ventes démultipliait les lignes d'encaissement, et le
                // total encaissé se trouvait multiplié par le nombre de ventes du jour — une caisse
                // de trois ventes s'affichait avec le triple de son contenu, donc manquante d'autant.
                // Le jour est celui de l'ouverture de la caisse.
                "(SELECT COUNT(*) FROM sales s WHERE s.sale_date = CAST(cr.begin_time AS date) AND s.user_id = cr.user_id) as number_of_transactions "
                + "FROM cash_register cr "
                + "INNER JOIN app_user u ON cr.user_id = u.id "
                + "LEFT JOIN cash_register_item cri ON cr.id = cri.cash_register_id "
                + "WHERE cr.begin_time >= :debut AND cr.begin_time <= :fin "
                + "GROUP BY cr.id, cr.begin_time, cr.end_time, cr.init_amount, cr.final_amount, cr.statut, u.first_name, u.last_name "
                + "ORDER BY cr.begin_time";

        Query query = entityManager.createNativeQuery(sql);
        query.setParameter("debut", debut);
        query.setParameter("fin", fin);

        @SuppressWarnings("unchecked")
        List<Object[]> results = query.getResultList();
        if (results.isEmpty()) {
            return new ArrayList<>();
        }
        Map<Integer, List<DailyCashRegisterReportDTO.PaymentModeBreakdown>> ventilations =
                listerVentilations(results.stream().map(row -> (Integer) row[0]).toList());

        List<DailyCashRegisterReportDTO> reports = new ArrayList<>();

        for (Object[] row : results) {
            Integer cashRegisterId = (Integer) row[0];
            String caisseLibelle = (String) row[1];
            LocalDateTime openingDate = row[2] != null ? LocalDateTime.parse(row[2] + "") : null;
            // row[3] et non row[2] : l'heure de fermeture atteste du moment du comptage, et c'est
            // elle qu'on oppose au caissier en cas d'écart.
            LocalDateTime closingDate = row[3] != null ? LocalDateTime.parse(row[3] + "") : null;
            long openingBalance = row[4] != null ? ((Number) row[4]).longValue() : 0L;
            Long closingBalance = row[5] != null ? ((Number) row[5]).longValue() : null;
            String statutStr = (String) row[6];
            String userName = (String) row[7];
            long totalSales = row[8] != null ? ((Number) row[8]).longValue() : 0L;
            long numberOfTransactions = row[9] != null ? ((Number) row[9]).longValue() : 0L;

            boolean isClosed = "CLOSED".equals(statutStr);

            // Calculate expected balance and discrepancy
            Integer expectedBalance = (int) openingBalance + (int) totalSales;
            Integer actualClosingBalance = closingBalance != null ? closingBalance.intValue() : 0;
            Integer discrepancy = isClosed ? (actualClosingBalance - expectedBalance) : 0;

            reports.add(new DailyCashRegisterReportDTO(
                    cashRegisterId,
                    caisseLibelle,
                    // le jour d'ouverture de la caisse, celui sous lequel le rapport du jour la range
                    openingDate != null ? openingDate.toLocalDate() : startDate,
                    openingDate,
                    closingDate,
                    (int) openingBalance,
                    actualClosingBalance,
                    expectedBalance,
                    discrepancy,
                    (int) totalSales,
                    (int) numberOfTransactions,
                    ventilations.getOrDefault(cashRegisterId, List.of()),
                    userName,
                    isClosed));
        }

        return reports;
    }

    /** La ventilation par mode de paiement de chaque caisse, pour toutes les caisses en une requête. */
    private Map<Integer, List<DailyCashRegisterReportDTO.PaymentModeBreakdown>> listerVentilations(
            List<Integer> cashRegisterIds) {
        String sql = "SELECT " + "cri.cash_register_id, "
                + "pm.libelle as mode_paiement, "
                + "SUM(cri.amount) as amount, "
                + "COUNT(*) as count "
                + "FROM cash_register_item cri "
                + "INNER JOIN payment_mode pm ON cri.payment_mode_code = pm.code "
                + "WHERE cri.cash_register_id IN (:cashRegisterIds) "
                + "GROUP BY cri.cash_register_id, pm.libelle "
                + "ORDER BY cri.cash_register_id, amount DESC";

        Query query = entityManager.createNativeQuery(sql);
        query.setParameter("cashRegisterIds", cashRegisterIds);

        @SuppressWarnings("unchecked")
        List<Object[]> results = query.getResultList();

        Map<Integer, List<DailyCashRegisterReportDTO.PaymentModeBreakdown>> ventilations = new HashMap<>();
        for (Object[] row : results) {
            String modePaiement = (String) row[1];
            Integer amount = row[2] != null ? ((Number) row[2]).intValue() : 0;
            Integer count = row[3] != null ? ((Number) row[3]).intValue() : 0;
            ventilations
                    .computeIfAbsent(((Number) row[0]).intValue(), id -> new ArrayList<>())
                    .add(new DailyCashRegisterReportDTO.PaymentModeBreakdown(modePaiement, amount, count));
        }
        return ventilations;
    }

    @Override
    public List<CashMovementDTO> getCashMovements(
            LocalDate startDate, LocalDate endDate, Long userId, Long cashRegisterId) {
        StringBuilder sql = new StringBuilder();
        sql.append("SELECT ");
        sql.append("s.id, ");
        sql.append("s.created_at as transaction_date, ");
        sql.append("CONCAT('Caisse ', cr.id) as cash_register_name, ");
        sql.append("u.first_name || ' ' || u.last_name as user_name, ");
        sql.append("'VENTE' as movement_type, ");
        sql.append("s.sales_amount as amount, ");
        sql.append("pm.libelle as payment_mode, ");
        sql.append("s.number_transaction as sale_number, ");
        sql.append("COALESCE(c.first_name || ' ' || c.last_name, 'Client comptant') as customer_name ");
        sql.append("FROM sales s ");
        sql.append("INNER JOIN app_user u ON s.user_id = u.id ");
        sql.append("LEFT JOIN cash_register cr ON s.sale_date = DATE(cr.begin_time) AND s.user_id = cr.user_id ");
        // La table s'appelle payment_transaction, et la vente s'y référence par sa clé composite
        // (sale_id, sale_date) : « payment » et « sales_id » n'existent pas, et la requête échouait
        // donc à chaque appel.
        sql.append("LEFT JOIN payment_transaction p ON p.sale_id = s.id AND p.sale_date = s.sale_date ");
        sql.append("LEFT JOIN payment_mode pm ON p.payment_mode_code = pm.code ");
        sql.append("LEFT JOIN customer c ON s.customer_id = c.id ");
        sql.append("WHERE s.sale_date BETWEEN :startDate AND :endDate ");
        sql.append("AND s.statut = 'CLOSED' ");

        if (userId != null) {
            sql.append("AND s.user_id = :userId ");
        }

        if (cashRegisterId != null) {
            sql.append("AND cr.id = :cashRegisterId ");
        }

        sql.append("ORDER BY s.created_at DESC");

        Query query = entityManager.createNativeQuery(sql.toString());
        query.setParameter("startDate", startDate);
        query.setParameter("endDate", endDate);

        if (userId != null) {
            query.setParameter("userId", userId);
        }

        if (cashRegisterId != null) {
            query.setParameter("cashRegisterId", cashRegisterId);
        }

        @SuppressWarnings("unchecked")
        List<Object[]> results = query.getResultList();

        return results.stream()
                .map(row -> {
                    Long id = row[0] != null ? ((Number) row[0]).longValue() : null;
                    // created_at est un horodatage : on n'en garde que la date, la chaîne complète
                    // n'étant pas parsable en LocalDate.
                    LocalDate transactionDate =
                            row[1] instanceof LocalDateTime dateHeure ? dateHeure.toLocalDate() : null;
                    String cashRegisterName = (String) row[2];
                    String userName = (String) row[3];
                    String movementType = (String) row[4];
                    Integer amount = row[5] != null ? ((Number) row[5]).intValue() : 0;
                    String paymentMode = (String) row[6];
                    String saleNumber = (String) row[7];
                    String customerName = (String) row[8];

                    return new CashMovementDTO(
                            id,
                            transactionDate,
                            cashRegisterName,
                            userName,
                            movementType,
                            amount,
                            paymentMode,
                            saleNumber,
                            customerName);
                })
                .toList();
    }

    @Override
    public List<DailyCashRegisterReportDTO> getCashRegisterSummary(LocalDate startDate, LocalDate endDate) {
        // Toute la période en deux requêtes, et non un rapport par jour : mêmes caisses, dans le même ordre
        return calculerRapports(startDate, endDate);
    }
}
