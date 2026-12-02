package com.kobe.warehouse.service.dashboard.widget.provider;

import static com.kobe.warehouse.service.dashboard.widget.provider.WidgetFormat.avecLien;
import static com.kobe.warehouse.service.dashboard.widget.provider.WidgetFormat.buildRow;
import static com.kobe.warehouse.service.dashboard.widget.provider.WidgetFormat.lien;
import static com.kobe.warehouse.service.dashboard.widget.provider.WidgetFormat.zeroIfNull;

import com.kobe.warehouse.domain.enumeration.CashRegisterStatut;
import com.kobe.warehouse.service.cash_register.CashRegisterService;
import com.kobe.warehouse.service.cash_register.dto.CashRegisterDTO;
import com.kobe.warehouse.service.cash_register.dto.FetchCashRegisterParams;
import com.kobe.warehouse.service.dashboard.CaissierDashboardService;
import com.kobe.warehouse.service.dashboard.widget.WidgetData;
import com.kobe.warehouse.service.dashboard.widget.WidgetData.Column;
import com.kobe.warehouse.service.dashboard.widget.WidgetData.SeriesItem;
import com.kobe.warehouse.service.dashboard.widget.WidgetDataProvider;
import com.kobe.warehouse.service.dashboard.widget.WidgetPeriods;
import com.kobe.warehouse.service.dto.dashboard.CaisseStatusDTO;
import com.kobe.warehouse.service.dto.dashboard.DiffereARelancerDTO;
import com.kobe.warehouse.service.settings.AppConfigurationService;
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
    WidgetDataProvider caissesDuJourWidget(CashRegisterService cashRegisterService) {
        return WidgetDataProvider.of("caisses-du-jour", (context, params) -> {
            LocalDate aujourdhui = LocalDate.now();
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
                            Column.amount("especes", "Espèces"),
                            Column.amount("attendu", "Attendu"),
                            Column.ecart("ecart", "Écart")),
                    lignes.stream()
                            .map(c -> buildRow(
                                    "caissier",
                                    c.getUser() == null ? null : c.getUser().getFullName(),
                                    "etat",
                                    libelleEtat(c.getStatut()),
                                    "ouverture",
                                    c.getBeginTime(),
                                    "fermeture",
                                    estOuverte(c) ? null : c.getEndTime(),
                                    "especes",
                                    c.getCashAmount(),
                                    "attendu",
                                    c.getEstimateAmount(),
                                    "ecart",
                                    c.getGap()))
                            .toList(),
                    "%d caisse(s) ouverte(s) · %d écart(s) à la fermeture".formatted(ouvertes, ecarts));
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
            return new WidgetData.Kpi(
                    zeroIfNull(caisse.especesTheoriques()),
                    null,
                    devise(),
                    "Espèces théoriques · fond %s · ouverte à %s"
                            .formatted(amount(caisse.fondOuverture()), caisse.heureOuverture()));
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
                    "Total encaissé : %s · %d transaction(s)"
                            .formatted(amount(session.totalEncaisse()), zeroIfNull(session.nombreTransactions())));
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

    @Bean
    WidgetDataProvider differesARelancerWidget(CaissierDashboardService service) {
        return WidgetDataProvider.of("differes-a-relancer", (context, params) -> {
            var resume = service.getDifferesRelance();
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
                    resume == null
                            ? null
                            : "%d échéance(s) aujourd'hui · total dû %s"
                                    .formatted(
                                            zeroIfNull(resume.nombreEcheancesAujourdhui()),
                                            amount(resume.montantTotalDu())));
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
