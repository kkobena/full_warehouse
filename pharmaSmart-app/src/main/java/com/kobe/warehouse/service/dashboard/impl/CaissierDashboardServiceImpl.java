package com.kobe.warehouse.service.dashboard.impl;

import com.kobe.warehouse.domain.enumeration.CashRegisterStatut;
import com.kobe.warehouse.domain.enumeration.OrderStatut;
import com.kobe.warehouse.domain.enumeration.PaymentGroup;
import com.kobe.warehouse.repository.CommandeRepository;
import com.kobe.warehouse.repository.SalesRepository;
import com.kobe.warehouse.security.SecurityUtils;
import com.kobe.warehouse.service.cash_register.CashRegisterService;
import com.kobe.warehouse.service.cash_register.dto.CashRegisterDTO;
import com.kobe.warehouse.service.cash_register.dto.CashRegisterItemDTO;
import com.kobe.warehouse.service.dashboard.CaissierDashboardService;
import com.kobe.warehouse.service.dto.dashboard.CaisseStatusDTO;
import com.kobe.warehouse.service.dto.dashboard.CaissierDashboardDTO;
import com.kobe.warehouse.service.dto.dashboard.DiffereARelancerDTO;
import com.kobe.warehouse.service.dto.dashboard.EncaissementParModeDTO;
import com.kobe.warehouse.service.dto.dashboard.LivraisonAttendueDTO;
import com.kobe.warehouse.service.dto.dashboard.ResumeDifferesDTO;
import com.kobe.warehouse.service.dto.dashboard.SessionEncaissementsDTO;
import com.kobe.warehouse.service.dto.dashboard.VenteRecenteDTO;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class CaissierDashboardServiceImpl implements CaissierDashboardService {

    private static final DateTimeFormatter HEURE_FMT = DateTimeFormatter.ofPattern("HH:mm");

    private final CashRegisterService cashRegisterService;
    private final SalesRepository salesRepository;
    private final CommandeRepository commandeRepository;

    public CaissierDashboardServiceImpl(
            CashRegisterService cashRegisterService,
            SalesRepository salesRepository,
            CommandeRepository commandeRepository) {
        this.cashRegisterService = cashRegisterService;
        this.salesRepository = salesRepository;
        this.commandeRepository = commandeRepository;
    }

    @Override
    public CaissierDashboardDTO getDashboardData() {
        return new CaissierDashboardDTO(
                getCaisseStatus(),
                getSessionEncaissements(),
                getDifferesRelance(),
                getLivraisonsJour(),
                getVentesRecentes(8));
    }

    /**
     * La caisse lue par {@link CashRegisterService}, comme la liste des caisses et la tuile « Caisses et
     * encaissements » : mêmes espèces, même attendu. Le tableau de bord tenait ses propres requêtes, et son
     * « espèces théoriques » ignorait les sorties de caisse que l'écart, lui, retranche.
     */
    @Override
    public CaisseStatusDTO getCaisseStatus() {
        if (SecurityUtils.getCurrentUserLogin().isEmpty()) {
            return emptyStatus();
        }
        return cashRegisterService
                .findCaisseCourante()
                .map(caisse -> {
                    boolean ouverte = estOuverte(caisse);
                    if (!ouverte && !fermeeAujourdhui(caisse)) {
                        // Aucune session aujourd'hui : la seule information utile est la dernière fermeture
                        return new CaisseStatusDTO(0L, 0L, 0L, null, "FERMEE", caisse.getEndTime());
                    }
                    return new CaisseStatusDTO(
                            (long) caisse.getCashFund(),
                            caisse.getCashAmount(),
                            caisse.getEspecesAttendues(),
                            caisse.getBeginTime() == null
                                    ? null
                                    : caisse.getBeginTime().format(HEURE_FMT),
                            ouverte ? "OUVERTE" : "FERMEE",
                            ouverte ? null : caisse.getEndTime());
                })
                .orElseGet(this::emptyStatus);
    }

    private CaisseStatusDTO emptyStatus() {
        return new CaisseStatusDTO(0L, 0L, 0L, null, "FERMEE", null);
    }

    private static boolean estOuverte(CashRegisterDTO caisse) {
        return caisse.getStatut() == CashRegisterStatut.OPEN || caisse.getStatut() == CashRegisterStatut.PENDING;
    }

    private static boolean fermeeAujourdhui(CashRegisterDTO caisse) {
        return caisse.getEndTime() != null && caisse.getEndTime().toLocalDate().equals(LocalDate.now());
    }

    private static final Set<PaymentGroup> GROUPES_ENCAISSE =
            Set.of(PaymentGroup.CASH, PaymentGroup.MOBILE, PaymentGroup.CB, PaymentGroup.CHEQUE, PaymentGroup.VIREMENT);

    /** Le détail de la caisse courante, par mode : celui-là même dont la liste des caisses tire ses montants. */
    @Override
    public SessionEncaissementsDTO getSessionEncaissements() {
        if (SecurityUtils.getCurrentUserLogin().isEmpty()) {
            return emptySessionEncaissements();
        }
        CashRegisterDTO caisse = cashRegisterService
                .findCaisseCourante()
                .filter(c -> estOuverte(c) || fermeeAujourdhui(c))
                .orElse(null);
        if (caisse == null) {
            return emptySessionEncaissements();
        }

        Map<String, EncaissementParModeDTO> parMode = new LinkedHashMap<>();
        for (CashRegisterItemDTO ligne : caisse.getCashRegisterItems()) {
            String groupe = ligne.getPaymentGroup() == null
                    ? null
                    : ligne.getPaymentGroup().name();
            parMode.merge(
                    ligne.getPaymentModeCode(),
                    new EncaissementParModeDTO(
                            ligne.getPaymentModeCode(), ligne.getPaymentModeLibelle(), groupe, ligne.getMontantSigne()),
                    (a, b) -> new EncaissementParModeDTO(
                            a.code(), a.libelle(), a.paymentGroup(), a.montant() + b.montant()));
        }
        List<EncaissementParModeDTO> lignes = parMode.values().stream()
                .filter(l -> l.montant() != 0)
                .sorted(Comparator.comparingLong(EncaissementParModeDTO::montant)
                        .reversed())
                .toList();

        long totalEncaisse = 0L;
        long totalARecouvrerModes = 0L;
        for (EncaissementParModeDTO l : lignes) {
            if (l.paymentGroup() != null && GROUPES_ENCAISSE.contains(PaymentGroup.valueOf(l.paymentGroup()))) {
                totalEncaisse += l.montant();
            } else {
                totalARecouvrerModes += l.montant();
            }
        }

        // Compléments depuis les ventes (carnet + différé)
        List<Object[]> saleRows = salesRepository.findSalesEncaissementsForCaisse(caisse.getId());
        long carnet = 0L, differe = 0L;
        int nombreTransactions = 0;
        if (!saleRows.isEmpty()) {
            Object[] r = saleRows.getFirst();
            carnet = toLong(r[0]);
            differe = toLong(r[1]);
            nombreTransactions = toInt(r[2]);
        }

        long totalARecouvrer = totalARecouvrerModes + carnet + differe;

        return new SessionEncaissementsDTO(lignes, carnet, differe, totalEncaisse, totalARecouvrer, nombreTransactions);
    }

    private SessionEncaissementsDTO emptySessionEncaissements() {
        return new SessionEncaissementsDTO(List.of(), 0L, 0L, 0L, 0L, 0);
    }

    @Override
    public ResumeDifferesDTO getDifferesRelance() {
        List<Object[]> rows = salesRepository.findDifferesARelancer();

        List<DiffereARelancerDTO> differes = new ArrayList<>();
        long montantTotal = 0L;
        int nbAujourdhui = 0;

        for (Object[] row : rows) {
            Long saleId = toLong(row[0]);
            String clientNom = (String) row[1];
            String telephone = (String) row[2];
            long montantDu = toLong(row[3]);
            LocalDate date = toLocalDate(row[4]);
            int joursRetard = toInt(row[5]);
            Long customerId = row[6] == null ? null : toLong(row[6]);

            String urgence;
            if (joursRetard == 0) {
                urgence = "AUJOURD_HUI";
                nbAujourdhui++;
            } else if (joursRetard > 7) {
                urgence = "CRITIQUE";
            } else {
                urgence = "RETARD";
            }

            montantTotal += montantDu;
            differes.add(new DiffereARelancerDTO(
                    saleId, clientNom, telephone, montantDu, date, joursRetard, urgence, customerId));
        }

        return new ResumeDifferesDTO(nbAujourdhui, montantTotal, differes);
    }

    private static final Set<String> LIVRAISON_ORDER_STATUS =
            Set.of(OrderStatut.REQUESTED.name(), OrderStatut.RECEIVED.name());

    @Override
    public List<LivraisonAttendueDTO> getLivraisonsJour() {
        List<Object[]> rows = commandeRepository.findLivraisonsAttenduesAujourdhui(LIVRAISON_ORDER_STATUS);
        List<LivraisonAttendueDTO> result = new ArrayList<>();

        for (Object[] row : rows) {
            Integer commandeId = toInt(row[0]);
            String fournisseurNom = (String) row[1];
            Integer nombreRefs = toInt(row[2]);
            result.add(new LivraisonAttendueDTO(commandeId, fournisseurNom, nombreRefs));
        }

        return result;
    }

    @Override
    public List<VenteRecenteDTO> getVentesRecentes(Integer limit) {
        String login = SecurityUtils.getCurrentUserLogin().orElse(null);
        if (login == null) return Collections.emptyList();

        int maxResults = limit != null && limit > 0 ? limit : 8;
        List<Object[]> rows = salesRepository.findVentesRecentesByCaissier(login);

        List<VenteRecenteDTO> ventes = new ArrayList<>();
        for (Object[] row : rows.stream().limit(maxResults).toList()) {
            Long saleId = toLong(row[0]);
            String numeroRecu = (String) row[1];
            Long montant = toLong(row[2]);
            LocalDateTime date = toLocalDateTime(row[3]);
            String typeVente = (String) row[4];
            String clientNom = (String) row[5];

            ventes.add(new VenteRecenteDTO(
                    saleId,
                    numeroRecu,
                    montant,
                    date,
                    typeVente, // modePaiement dérivé du type
                    typeVente,
                    clientNom));
        }

        return ventes;
    }

    private static int toInt(Object value) {
        if (value == null) return 0;
        return ((Number) value).intValue();
    }

    private static long toLong(Object value) {
        if (value == null) return 0L;
        if (value instanceof BigDecimal bd) return bd.longValue();
        return ((Number) value).longValue();
    }

    private static LocalDateTime toLocalDateTime(Object value) {
        if (value == null) return null;
        if (value instanceof LocalDateTime ldt) return ldt;
        return null;
    }

    private static LocalDate toLocalDate(Object value) {
        if (value == null) return null;
        if (value instanceof LocalDate ld) return ld;
        return null;
    }
}
