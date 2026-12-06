package com.kobe.warehouse.service.dashboard.widget.provider;

import static com.kobe.warehouse.service.dashboard.widget.provider.WidgetFormat.avecLien;
import static com.kobe.warehouse.service.dashboard.widget.provider.WidgetFormat.buildRow;
import static com.kobe.warehouse.service.dashboard.widget.provider.WidgetFormat.formaterEntier;
import static com.kobe.warehouse.service.dashboard.widget.provider.WidgetFormat.lien;
import static com.kobe.warehouse.service.dashboard.widget.provider.WidgetFormat.zeroIfNull;

import com.kobe.warehouse.domain.AppUserNames;
import com.kobe.warehouse.domain.enumeration.CashRegisterStatut;
import com.kobe.warehouse.domain.enumeration.PaymentStatus;
import com.kobe.warehouse.service.cash_register.CashRegisterService;
import com.kobe.warehouse.service.cash_register.dto.CashRegisterDTO;
import com.kobe.warehouse.service.cash_register.dto.FetchCashRegisterParams;
import com.kobe.warehouse.service.dashboard.CaissierDashboardService;
import com.kobe.warehouse.service.dashboard.widget.WidgetData;
import com.kobe.warehouse.service.dashboard.widget.WidgetData.Column;
import com.kobe.warehouse.service.dashboard.widget.WidgetData.SeriesItem;
import com.kobe.warehouse.service.dashboard.widget.WidgetDataProvider;
import com.kobe.warehouse.service.dashboard.widget.WidgetPeriods;
import com.kobe.warehouse.service.dashboard.widget.WidgetPeriods.Period;
import com.kobe.warehouse.service.dto.dashboard.CaisseStatusDTO;
import com.kobe.warehouse.service.dto.dashboard.DiffereARelancerDTO;
import com.kobe.warehouse.service.dto.records.VenteModePaimentRecord;
import com.kobe.warehouse.service.reglement.differe.dto.DiffereSummary;
import com.kobe.warehouse.service.reglement.differe.service.ReglementDiffereService;
import com.kobe.warehouse.service.settings.AppConfigurationService;
import com.kobe.warehouse.service.stat.DashboardService;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.domain.Pageable;

/**
 * Widgets « Caisse ». Ceux marqués « moi » lisent la caisse de l'utilisateur connecté :
 * {@link CaissierDashboardService} filtre lui-même sur le contexte de sécurité.
 */
@Configuration
public class CaisseWidgets extends AbstractWidgets {

    public CaisseWidgets(AppConfigurationService appConfigurationService) {
        super(appConfigurationService);
    }

    /**
     * Titulaire : toutes les caisses du jour — celles encore ouvertes, quel que soit le jour de leur
     * ouverture, puis celles ouvertes aujourd'hui et déjà fermées. L'écart n'existe qu'une fois le
     * billetage saisi à la fermeture. Le service de supervision applique lui-même le cloisonnement
     * par magasin.
     */
    @Bean
    WidgetDataProvider caissesDuJourWidget(CashRegisterService cashRegisterService, DashboardService dashboardService) {
        return WidgetDataProvider.of("caisses-du-jour", (context, params) -> {
            LocalDate aujourdhui = LocalDate.now();
            // Encaissements du jour par mode, en bande au-dessus des caisses : la même journée que le tableau, quelle
            // que soit la période du tableau de bord. Remplace « Modes de règlement » à côté des caisses.
            List<WidgetData.Compteur> modes =
                    dashboardService
                            .getCaGroupingByPaimentMode(new Period(aujourdhui, aujourdhui).toVenteParam())
                            .stream()
                            .filter(r -> zeroIfNull(r.paidAmount()) != 0)
                            .sorted(Comparator.comparingInt((VenteModePaimentRecord r) -> zeroIfNull(r.paidAmount()))
                                    .reversed())
                            .map(r -> new WidgetData.Compteur(r.libelle(), zeroIfNull(r.paidAmount()), null, "amount"))
                            .toList();
            Map<Integer, CashRegisterDTO> caisses = new LinkedHashMap<>();
            cashRegisterService
                    .fetchCashRegisters(
                            new FetchCashRegisterParams(
                                    null,
                                    Set.of(CashRegisterStatut.OPEN, CashRegisterStatut.PENDING),
                                    null,
                                    null,
                                    null,
                                    null,
                                    null),
                            Pageable.ofSize(50))
                    .forEach(c -> caisses.put(c.getId(), c));
            cashRegisterService
                    .fetchCashRegisters(
                            new FetchCashRegisterParams(
                                    null,
                                    Set.of(CashRegisterStatut.CLOSED, CashRegisterStatut.VALIDATED),
                                    aujourdhui,
                                    aujourdhui,
                                    null,
                                    null,
                                    null),
                            Pageable.ofSize(50))
                    .forEach(c -> caisses.putIfAbsent(c.getId(), c));
            List<CashRegisterDTO> lignes = caisses.values().stream()
                    .sorted(Comparator.comparing((CashRegisterDTO c) -> !estOuverte(c))
                            .thenComparing(
                                    CashRegisterDTO::getBeginTime, Comparator.nullsLast(Comparator.reverseOrder())))
                    .toList();
            long ouvertes = lignes.stream().filter(CaisseWidgets::estOuverte).count();
            long ecarts = lignes.stream()
                    .filter(c -> c.getGap() != null && c.getGap() != 0)
                    .count();
            return new WidgetData.Table(
                    List.of(
                            Column.text("caissier", "Caissier"),
                            Column.text("etat", "État"),
                            new Column("ouverture", "Ouverture", "datetime"),
                            new Column("fermeture", "Fermeture", "datetime"),
                            Column.amount("fond", "Fond"),
                            Column.amount("especes", "Espèces"),
                            Column.amount("attendu", "Attendu"),
                            Column.amount("compte", "Compté"),
                            Column.ecart("ecart", "Écart")),
                    lignes.stream()
                            .map(c -> avecLien(
                                    buildRow(
                                            "caissier",
                                            c.getUser() == null
                                                    ? null
                                                    : AppUserNames.shortName(
                                                            c.getUser().getLastName(),
                                                            c.getUser().getFirstName()),
                                            "etat",
                                            libelleEtat(c.getStatut()),
                                            "ouverture",
                                            c.getBeginTime(),
                                            "fermeture",
                                            estOuverte(c) ? null : c.getEndTime(),
                                            "fond",
                                            c.getCashFund(),
                                            // Ouverte, la caisse porte ses espèces du moment (CashRegisterService)
                                            "especes",
                                            c.getCashAmount(),
                                            // Écart = compté − attendu, lisible sur la ligne
                                            "attendu",
                                            c.getEspecesAttendues(),
                                            "compte",
                                            c.getTicketing() == null
                                                    ? null
                                                    : c.getTicketing().totalAmount(),
                                            "ecart",
                                            c.getGap()),
                                    lienMouvements(c, aujourdhui)))
                            .toList(),
                    "%s caisse(s) ouverte(s) · %s écart(s) à la fermeture"
                            .formatted(formaterEntier(ouvertes), formaterEntier(ecarts)),
                    modes);
        });
    }

    private static boolean estOuverte(CashRegisterDTO caisse) {
        return caisse.getStatut() == CashRegisterStatut.OPEN || caisse.getStatut() == CashRegisterStatut.PENDING;
    }

    private static String libelleEtat(CashRegisterStatut statut) {
        if (statut == null) {
            return null;
        }
        return switch (statut) {
            case OPEN -> "Ouverte";
            case PENDING -> "En attente";
            case CLOSED -> "Fermée";
            case VALIDATED -> "Validée";
        };
    }

    /** Moi : état de ma caisse. */
    @Bean
    WidgetDataProvider maCaisseWidget(CaissierDashboardService service) {
        return WidgetDataProvider.of("ma-caisse", (context, params) -> {
            CaisseStatusDTO caisse = service.getCaisseStatus();
            if (caisse == null || !"OUVERTE".equals(caisse.etat())) {
                return new WidgetData.Kpi(null, null, devise(), "Caisse fermée");
            }
            // Les encaissements de la session, par mode, en répartition sous les espèces (ex-« Mes
            // encaissements ») : la caisse et ce qui y est entré, dans une seule tuile.
            var session = service.getSessionEncaissements();
            List<WidgetData.Kpi.Part> modes = session == null || session.lignes() == null
                    ? List.of()
                    : session.lignes().stream()
                            .filter(l -> zeroIfNull(l.montant()) != 0)
                            .map(l -> new WidgetData.Kpi.Part(l.libelle(), zeroIfNull(l.montant())))
                            .toList();
            return new WidgetData.Kpi(
                    zeroIfNull(caisse.especesTheoriques()),
                    null,
                    devise(),
                    "Espèces théoriques · fond %s · ouverte à %s"
                            .formatted(amount(caisse.fondOuverture()), caisse.heureOuverture()),
                    null,
                    session == null
                            ? List.of()
                            : List.of(
                                    new WidgetData.Kpi.Secondary(
                                            "Encaissé", zeroIfNull(session.totalEncaisse()), devise()),
                                    new WidgetData.Kpi.Secondary(
                                            "Transactions", zeroIfNull(session.nombreTransactions()), null),
                                    new WidgetData.Kpi.Secondary(
                                            "À recouvrer", zeroIfNull(session.totalARecouvrer()), devise())),
                    null,
                    null,
                    modes.isEmpty() ? null : modes);
        });
    }

    /** Moi : encaissements de ma session, par mode. */
    @Bean
    WidgetDataProvider mesEncaissementsWidget(CaissierDashboardService service) {
        return WidgetDataProvider.of("mes-encaissements", (context, params) -> {
            var session = service.getSessionEncaissements();
            if (session == null || session.lignes() == null) {
                return new WidgetData.Series(List.of(), List.of(new SeriesItem("Montant", List.of())), null);
            }
            return new WidgetData.Series(
                    session.lignes().stream().map(l -> l.libelle()).toList(),
                    List.of(new SeriesItem(
                            "Montant",
                            session.lignes().stream()
                                    .map(l -> zeroIfNull(l.montant()))
                                    .toList())),
                    "Total encaissé : %s · %s transaction(s)"
                            .formatted(amount(session.totalEncaisse()), formaterEntier(session.nombreTransactions())));
        });
    }

    /** Moi : mes dernières ventes. Paramètre : {@code limite} = 8. */
    @Bean
    WidgetDataProvider mesVentesRecentesWidget(CaissierDashboardService service) {
        return WidgetDataProvider.of(
                "mes-ventes-recentes",
                (context, params) -> new WidgetData.Table(
                        List.of(
                                new Column("date", "Heure", "datetime"),
                                Column.text("recu", "Reçu"),
                                Column.text("client", "Client"),
                                Column.text("type", "Type"),
                                Column.amount("montant", "Montant TTC")),
                        service.getVentesRecentes(WidgetPeriods.intParam(params, "limite", 8, 1, 30)).stream()
                                .map(v -> buildRow(
                                        "date",
                                        v.dateVente(),
                                        "recu",
                                        v.numeroRecu(),
                                        "client",
                                        v.clientNom(),
                                        "type",
                                        v.typeVente(),
                                        "montant",
                                        v.montant()))
                                .toList(),
                        null));
    }

    /**
     * Différés clients : le restant dû de toute l'officine en bande (ex-« Différés clients »), puis les ventes à
     * relancer, les plus anciennes d'abord. La liste s'arrête à 30 (`SalesRepository.findDifferesARelancer`) : son
     * total n'est donc pas celui de la bande, qui vient de {@code getDiffereSummary}.
     */
    @Bean
    WidgetDataProvider differesARelancerWidget(
            CaissierDashboardService service, ReglementDiffereService reglementDiffereService) {
        return WidgetDataProvider.of("differes-a-relancer", (context, params) -> {
            var resume = service.getDifferesRelance();
            DiffereSummary differes = reglementDiffereService.getDiffereSummary(null, Set.of(PaymentStatus.IMPAYE));
            List<WidgetData.Compteur> bande = differes == null
                    ? List.of()
                    : List.of(
                            new WidgetData.Compteur("Restant dû", zeroIfNull(differes.rest()), "warning", "amount"),
                            new WidgetData.Compteur("Accordé", zeroIfNull(differes.saleAmount()), null, "amount"),
                            new WidgetData.Compteur("Remboursé", zeroIfNull(differes.paidAmount()), null, "amount"));
            List<java.util.Map<String, Object>> rows = resume == null || resume.differes() == null
                    ? List.of()
                    : resume.differes().stream()
                            .map(d -> avecLien(
                                    buildRow(
                                            "client",
                                            d.clientNom(),
                                            "telephone",
                                            d.clientTelephone(),
                                            "montant",
                                            d.montantDu(),
                                            "echeance",
                                            d.dateEcheance(),
                                            "retard",
                                            d.joursRetard()),
                                    lienDiffere(d)))
                            .toList();
            return new WidgetData.Table(
                    List.of(
                            Column.text("client", "Client"),
                            Column.text("telephone", "Téléphone"),
                            Column.amount("montant", "Montant dû"),
                            new Column("echeance", "Échéance", "date"),
                            Column.number("retard", "Retard (j)")),
                    rows,
                    rows.size() >= 30
                            ? "Les 30 plus anciens · %s échéance(s) aujourd'hui"
                                    .formatted(formaterEntier(resume.nombreEcheancesAujourdhui()))
                            : resume == null
                                    ? null
                                    : "%s échéance(s) aujourd'hui"
                                            .formatted(formaterEntier(resume.nombreEcheancesAujourdhui())),
                    bande);
        });
    }

    @Bean
    WidgetDataProvider livraisonsDuJourWidget(CaissierDashboardService service) {
        return WidgetDataProvider.of(
                "livraisons-du-jour",
                (context, params) -> new WidgetData.Table(
                        List.of(Column.text("fournisseur", "Fournisseur"), Column.number("references", "Références")),
                        service.getLivraisonsJour().stream()
                                .map(l ->
                                        buildRow("fournisseur", l.fournisseurNom(), "references", l.nombreReferences()))
                                .toList(),
                        null));
    }

    /**
     * Les mouvements de cette caisse : son caissier, de son ouverture à sa fermeture — ou à aujourd'hui tant qu'elle
     * est ouverte (une caisse peut rester ouverte plusieurs jours).
     */
    private static Map<String, Object> lienMouvements(CashRegisterDTO caisse, LocalDate aujourdhui) {
        if (caisse.getUser() == null || caisse.getUser().getId() == null) {
            return null;
        }
        Map<String, Object> lien = lien("mvt-caisse", caisse.getUser().getId());
        LocalDate debut = caisse.getBeginTime() == null
                ? aujourdhui
                : caisse.getBeginTime().toLocalDate();
        LocalDate fin = estOuverte(caisse) || caisse.getEndTime() == null
                ? aujourdhui
                : caisse.getEndTime().toLocalDate();
        lien.put("du", debut);
        lien.put("au", fin);
        return lien;
    }

    /** Les différés du client, à partir de la date de cette vente (la plus ancienne à relancer). */
    private static Map<String, Object> lienDiffere(DiffereARelancerDTO differe) {
        if (differe.customerId() == null) {
            return null;
        }
        Map<String, Object> lien = lien("differe-client", differe.customerId());
        lien.put("du", differe.dateEcheance());
        return lien;
    }
}
