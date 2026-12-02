package com.kobe.warehouse.service.dashboard.impl;

import com.kobe.warehouse.service.dashboard.ResponsableCommandeDashboardService;
import com.kobe.warehouse.service.dashboard.mapper.DashboardDTOMapper;
import com.kobe.warehouse.service.dto.dashboard.*;
import com.kobe.warehouse.service.dto.report.StockAlertDTO;
import com.kobe.warehouse.service.report.ABCParetoReportService;
import com.kobe.warehouse.service.report.StockAlertReportService;
import com.kobe.warehouse.service.report.SupplierPerformanceReportService;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class ResponsableCommandeDashboardServiceImpl implements ResponsableCommandeDashboardService {

    @PersistenceContext
    private EntityManager entityManager;

    private final StockAlertReportService stockAlertReportService;
    private final ABCParetoReportService abcParetoReportService;
    private final SupplierPerformanceReportService supplierPerformanceReportService;
    private final DashboardDTOMapper mapper;

    public ResponsableCommandeDashboardServiceImpl(
            StockAlertReportService stockAlertReportService,
            ABCParetoReportService abcParetoReportService,
            SupplierPerformanceReportService supplierPerformanceReportService,
            DashboardDTOMapper mapper) {
        this.stockAlertReportService = stockAlertReportService;
        this.abcParetoReportService = abcParetoReportService;
        this.supplierPerformanceReportService = supplierPerformanceReportService;
        this.mapper = mapper;
    }

    @Override
    public ResponsableCommandeDashboardDTO getDashboardData() {
        return new ResponsableCommandeDashboardDTO(
                getStockAlerts(),
                getCommandesEnCours(),
                getPeremptions(),
                getRotationStock(),
                getSuggestionsReappro(),
                getAnalyseABC(),
                getPerformanceFournisseurs(5));
    }

    @Override
    public StockAlertsDTO getStockAlerts() {
        List<StockAlertDTO> stockAlerts =
                stockAlertReportService.getStockAlerts(null, Pageable.unpaged()).getContent();
        return mapper.toStockAlertsDTO(stockAlerts);
    }

    @Override
    public CommandesEnCoursDTO getCommandesEnCours() {
        // La colonne est order_status, et ses seules valeurs admises par la contrainte CHECK sont
        // REQUESTED, RECEIVED et CLOSED : commande passée, bon de livraison en cours de saisie,
        // commande soldée. Les deux premières sont « en cours ».
        String queryEnAttente = """
            SELECT COUNT(*) FROM commande
            WHERE order_status = 'REQUESTED'
        """;

        String queryAReceptionner = """
            SELECT COUNT(*) FROM commande
            WHERE order_status = 'RECEIVED'
        """;

        // Au coût, HT : `gross_amount` vaut le coût des lignes tant que la commande est passée, puis le
        // montant HT du bon saisi à la réception. `order_amount` est la commande au prix de vente.
        String queryMontantTotal = """
            SELECT COALESCE(SUM(c.gross_amount), 0)
            FROM commande c
            WHERE c.order_status IN ('REQUESTED', 'RECEIVED')
        """;

        Integer enAttente =
                ((Number) entityManager.createNativeQuery(queryEnAttente).getSingleResult()).intValue();
        Integer aReceptionner =
                ((Number) entityManager.createNativeQuery(queryAReceptionner).getSingleResult()).intValue();
        Long totalMontant =
                ((Number) entityManager.createNativeQuery(queryMontantTotal).getSingleResult()).longValue();

        return new CommandesEnCoursDTO(enAttente, aReceptionner, totalMontant);
    }

    @Override
    public PeremptionsDTO getPeremptions() {
        LocalDate now = LocalDate.now();
        LocalDate unMoisPlus = now.plusMonths(1);
        LocalDate troisMoisPlus = now.plusMonths(3);
        LocalDate sixMoisPlus = now.plusMonths(6);

        // Valeur au prix d'achat HT du lot, comme le bandeau d'alertes : c'est ce que l'officine perd si le lot périme.
        // Elle était au prix de vente TTC du produit, qui gonflait la perte de la marge et de la TVA.
        String query = """
            WITH lots AS (
                SELECT l.produit_id,
                       l.expiry_date,
                       l.current_quantity::numeric * COALESCE(l.prixachat, 0) AS valeur
                FROM lot l
                WHERE l.statut = 'AVAILABLE'
                  AND l.current_quantity > 0
                  AND l.expiry_date IS NOT NULL
                  AND l.expiry_date <= :sixMoisPlus
            )
            SELECT
                COUNT(DISTINCT produit_id) FILTER (WHERE expiry_date >= :now AND expiry_date < :unMoisPlus),
                COUNT(DISTINCT produit_id) FILTER (WHERE expiry_date >= :unMoisPlus AND expiry_date < :troisMoisPlus),
                COUNT(DISTINCT produit_id) FILTER (WHERE expiry_date >= :troisMoisPlus),
                COALESCE(SUM(valeur) FILTER (WHERE expiry_date >= :now), 0),
                COALESCE(SUM(valeur) FILTER (WHERE expiry_date >= :now AND expiry_date < :unMoisPlus), 0),
                COALESCE(SUM(valeur) FILTER (WHERE expiry_date >= :unMoisPlus AND expiry_date < :troisMoisPlus), 0),
                COALESCE(SUM(valeur) FILTER (WHERE expiry_date >= :troisMoisPlus), 0),
                COUNT(DISTINCT produit_id) FILTER (WHERE expiry_date < :now),
                COALESCE(SUM(valeur) FILTER (WHERE expiry_date < :now), 0)
            FROM lots
        """;

        Object[] result = (Object[]) entityManager
                .createNativeQuery(query)
                .setParameter("now", now)
                .setParameter("unMoisPlus", unMoisPlus)
                .setParameter("troisMoisPlus", troisMoisPlus)
                .setParameter("sixMoisPlus", sixMoisPlus)
                .getSingleResult();

        return new PeremptionsDTO(
                ((Number) result[0]).intValue(),
                ((Number) result[1]).intValue(),
                ((Number) result[2]).intValue(),
                ((Number) result[3]).longValue(),
                ((Number) result[4]).longValue(),
                ((Number) result[5]).longValue(),
                ((Number) result[6]).longValue(),
                ((Number) result[7]).intValue(),
                ((Number) result[8]).longValue());
    }

    @Override
    public RotationStockDTO getRotationStock() {
        // Même définition que le rapport de rotation : `v_stock_rotation`, rotation ANNUELLE en quantités (ventes
        // clôturées des 12 derniers mois ÷ stock cumulé de tous les emplacements), NULL quand il n'y a pas de stock.
        // L'ancien calcul prenait 30 jours de ventes face à des seuils annuels, en division entière, et joignait
        // `stock_produit` ligne à ligne : 94 % de produits « lents » pour une « rotation moyenne » de 322×.
        // La moyenne est pondérée par le stock : total vendu ÷ total en stock, pas une moyenne de ratios.
        String query = """
            SELECT
                COUNT(*) FILTER (WHERE rotation_annuelle_qte >= 4)                                AS rapide,
                COUNT(*) FILTER (WHERE rotation_annuelle_qte >= 2 AND rotation_annuelle_qte < 4) AS normal,
                COUNT(*) FILTER (WHERE rotation_annuelle_qte < 2)                                 AS lent,
                ROUND(SUM(qte_vendue_12_mois)::numeric / NULLIF(SUM(stock_quantite), 0), 2)       AS moyenne
            FROM v_stock_rotation
            WHERE rotation_annuelle_qte IS NOT NULL
        """;
        Object[] r = (Object[]) entityManager.createNativeQuery(query).getSingleResult();
        double moyenne = r[3] == null ? 0.0 : ((Number) r[3]).doubleValue();
        return new RotationStockDTO(
                moyenne, ((Number) r[0]).intValue(), ((Number) r[1]).intValue(), ((Number) r[2]).intValue());
    }

    /**
     * Produits à commander selon SEMOIS ({@code v_semois_suggestion}), le moteur de l'onglet Suggestions de l'écran
     * Commande : vente mensuelle moyenne non nulle et stock sous le stock objectif. C'est exactement le compteur « À
     * commander » du bandeau ({@code SemoisSuggestionViewRepository.countUrgentProducts}) — une règle maison au seuil
     * mini donnait 17 produits face aux 68 du bandeau. Le magasin est l'officine, comme pour le bandeau.
     */
    private static final String SUGGESTIONS_FROM = """
            FROM v_semois_suggestion s
            JOIN produit p ON p.id = s.produit_id
            WHERE s.magasin_id = (SELECT m.id FROM magasin m WHERE m.type_magasin = 'OFFICINE' ORDER BY m.id LIMIT 1)
              AND s.vmm > 0
              AND s.stock_actuel < s.stock_objectif
            """;

    @Override
    public long compterSuggestionsReappro() {
        return ((Number) entityManager
                        .createNativeQuery("SELECT COUNT(*) " + SUGGESTIONS_FROM)
                        .getSingleResult())
                .longValue();
    }

    @Override
    public List<SuggestionReapproDTO> getSuggestionsReappro() {
        // Les ruptures d'abord, puis ce qui est passé sous la marge de sécurité, puis le reste ; à niveau égal, la plus
        // grosse quantité à commander.
        String query = """
                SELECT
                    s.produit_id,
                    s.libelle,
                    s.code_cip,
                    s.stock_actuel,
                    s.vmm,
                    s.quantite_a_commander,
                    s.fournisseur_id,
                    s.fournisseur_libelle,
                    s.delai_livraison_jours,
                    p.regular_unit_price,
                    CASE WHEN s.stock_actuel <= 0 THEN 'RUPTURE'
                         WHEN s.stock_actuel < s.marge_securite THEN 'URGENT'
                         ELSE 'A_REASSORTIR' END AS niveau
                """ + SUGGESTIONS_FROM + """
                ORDER BY CASE WHEN s.stock_actuel <= 0 THEN 0
                              WHEN s.stock_actuel < s.marge_securite THEN 1
                              ELSE 2 END,
                         s.quantite_a_commander DESC,
                         s.libelle
                LIMIT 50
                """;

        @SuppressWarnings("unchecked")
        List<Object[]> results = entityManager.createNativeQuery(query).getResultList();

        List<SuggestionReapproDTO> suggestions = new ArrayList<>();
        for (Object[] row : results) {
            suggestions.add(new SuggestionReapproDTO(
                    ((Number) row[0]).longValue(), // produitId
                    (String) row[1], // produitLibelle
                    (String) row[2], // codeCip
                    ((Number) row[3]).intValue(), // stockActuel
                    ((Number) row[4]).intValue(), // consommationMoyenne : VMM SEMOIS, par mois
                    ((Number) row[5]).intValue(), // quantiteSuggeree : quantité à commander SEMOIS
                    row[6] != null ? ((Number) row[6]).longValue() : null, // fournisseurId
                    (String) row[7], // fournisseurName
                    row[8] != null ? ((Number) row[8]).intValue() : null, // delaiLivraison
                    row[9] != null ? ((Number) row[9]).longValue() : null, // prixUnitaire
                    (String) row[10] // niveau
                    ));
        }

        return suggestions;
    }

    @Override
    public AnalyseABCDTO getAnalyseABC() {
        return mapper.toAnalyseABCDTO(abcParetoReportService.getABCParetoSummary());
    }

    @Override
    public List<PerformanceFournisseurDTO> getPerformanceFournisseurs(Integer top) {
        return mapper.toPerformanceFournisseurDTOList(
                supplierPerformanceReportService.getTopSuppliersByVolume(top != null ? top : 5));
    }
}
