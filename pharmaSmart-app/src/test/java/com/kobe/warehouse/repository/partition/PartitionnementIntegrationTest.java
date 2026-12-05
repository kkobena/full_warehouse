package com.kobe.warehouse.repository.partition;

import static org.assertj.core.api.Assertions.assertThat;

import com.kobe.warehouse.domain.enumeration.InvoiceStatut;
import com.kobe.warehouse.domain.enumeration.MouvementProduit;
import com.kobe.warehouse.domain.enumeration.OrderStatut;
import com.kobe.warehouse.domain.enumeration.PaimentStatut;
import com.kobe.warehouse.domain.enumeration.SalesStatut;
import com.kobe.warehouse.domain.enumeration.TypeDeliveryReceipt;
import com.kobe.warehouse.repository.CommandeRepository;
import com.kobe.warehouse.repository.FactureTiersPayantRepository;
import com.kobe.warehouse.repository.InventoryTransactionRepository;
import com.kobe.warehouse.repository.OrderLineRepository;
import com.kobe.warehouse.repository.PaymentTransactionRepository;
import com.kobe.warehouse.repository.SalesLineRepository;
import com.kobe.warehouse.repository.SalesRepository;
import com.kobe.warehouse.repository.ThirdPartySaleLineRepository;
import com.kobe.warehouse.test.EspionDePlans;
import com.kobe.warehouse.test.IntegrationPostgresDatabase;
import jakarta.persistence.EntityManager;
import jakarta.persistence.EntityManagerFactory;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.TreeSet;
import java.util.stream.Collectors;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.springframework.data.domain.PageRequest;
import org.springframework.orm.jpa.SharedEntityManagerCreator;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.DefaultTransactionDefinition;
import org.testcontainers.junit.jupiter.Testcontainers;

/**
 * Le partitionnement par date n'apporte rien si les requêtes ne laissent pas PostgreSQL écarter les partitions
 * hors période. Ce test exécute les requêtes des repositories qui touchent une table partitionnée — y compris les
 * fonctions PL/pgSQL des rapports, dont les requêtes internes sont observées une à une — et relève, plan
 * exécuté à l'appui ({@link EspionDePlans}), les partitions réellement parcourues.
 *
 * <p>La base porte trois partitions annuelles par table (année passée, courante, suivante). Chaque cas déclare
 * ce qu'il est en droit d'attendre :
 *
 * <ul>
 *   <li>{@link Attente#ELAGUEE} — la requête filtre sur la clé de partition : seules les années de la période
 *       peuvent être parcourues. Une autre partition parcourue fait échouer le test ;
 *   <li>{@link Attente#AUTRE_DATE} / {@link Attente#SANS_FILTRE} — la requête filtre sur une autre date que la clé,
 *       ou sur aucune : toutes les partitions sont parcourues par construction. Relevé dans le rapport, sans
 *       échec — c'est une information sur le coût, pas une régression.
 * </ul>
 *
 * <p>Le rapport complet est écrit dans {@code target/partitionnement-rapport.md}.
 */
@Testcontainers(disabledWithoutDocker = true)
class PartitionnementIntegrationTest {

    enum Attente {
        ELAGUEE,
        AUTRE_DATE,
        SANS_FILTRE
    }

    private record Cas(String nom, Attente attente, Set<Integer> annees, Runnable appel) {}

    private record Resultat(Cas cas, List<EspionDePlans.Plan> plans, String erreur, List<String> violations) {}

    private static final int ANNEE = LocalDate.now().getYear();
    private static final LocalDate DEBUT = LocalDate.of(ANNEE, 3, 1);
    private static final LocalDate FIN = LocalDate.of(ANNEE, 3, 31);
    private static final String[] STATUTS = {"CLOSED"};
    private static final String[] CA = {"CA"};

    private static final Set<Integer> DEPUIS_LA_PERIODE = Set.of(ANNEE, ANNEE + 1);
    private static final Set<Integer> JUSQUA_LA_PERIODE = Set.of(ANNEE - 1, ANNEE);

    /**
     * Tables d'un cas qui ne peuvent être bornées que d'un côté sans changer les résultats. Le filtre ajouté à une
     * table jointe ne doit découler que des conditions existantes :
     *
     * <ul>
     *   <li>une ligne, un dossier ou un paiement n'est jamais antérieur à sa vente (ni une ligne de commande à sa
     *       commande) : il reçoit la borne basse de la période, pas la haute — une ligne ajoutée après minuit à une
     *       vente reprise porte la date du lendemain ({@link #DEPUIS_LA_PERIODE}) ;
     *   <li>à l'inverse, une commande atteinte depuis ses lignes filtrées n'en reçoit que la borne haute
     *       ({@link #JUSQUA_LA_PERIODE}) ;
     * </ul>
     *
     * <p>{@code payment_transaction} est partitionnée sur la date du paiement, non sur celle de la vente.
     */
    private static final Map<String, Map<String, Set<Integer>>> BORNES_PAR_TABLE = Map.ofEntries(
            Map.entry("fn sales_summary_json", Map.of("payment_transaction", DEPUIS_LA_PERIODE)),
            Map.entry(
                    "fn rapport_activite_vente_report",
                    Map.of("sales_line", DEPUIS_LA_PERIODE, "payment_transaction", DEPUIS_LA_PERIODE)),
            Map.entry("fn sales_summary_by_type_json", Map.of("payment_transaction", DEPUIS_LA_PERIODE)),
            Map.entry("fn sales_balance", Map.of("payment_transaction", DEPUIS_LA_PERIODE)),
            Map.entry("fn tableau_pharmacien_report", Map.of("payment_transaction", DEPUIS_LA_PERIODE)),
            Map.entry("fn tableau_pharmacien_month_report", Map.of("payment_transaction", DEPUIS_LA_PERIODE)),
            Map.entry("fn fetch_product_quantity_sold_json", Map.of("sales_line", DEPUIS_LA_PERIODE)),
            Map.entry("SalesLine.getHistoriqueVenteMensuelleSummary", Map.of("sales_line", DEPUIS_LA_PERIODE)),
            Map.entry("SalesLine.findAll(filterByPeriode)", Map.of("sales_line", DEPUIS_LA_PERIODE)),
            Map.entry("fn get_historique_vente", Map.of("sales_line", DEPUIS_LA_PERIODE)),
            Map.entry("fn get_product_sales_summary_monthly", Map.of("sales_line", DEPUIS_LA_PERIODE)),
            Map.entry("fn get_product_sales_summary", Map.of("sales_line", DEPUIS_LA_PERIODE)),
            Map.entry("TPSL.findAll(periodeCriteria)", Map.of("third_party_sale_line", DEPUIS_LA_PERIODE)),
            Map.entry(
                    "OrderLine.findDetailAllByCommandeIdAndCommandeOrderDate", Map.of("order_line", DEPUIS_LA_PERIODE)),
            Map.entry("OrderLine.getHistoriqueAchat", Map.of("order_line", DEPUIS_LA_PERIODE)),
            Map.entry("OrderLine.getHistoriqueAchatSummary", Map.of("commande", JUSQUA_LA_PERIODE)),
            Map.entry("fn get_product_order_summary_monthly", Map.of("commande", JUSQUA_LA_PERIODE)));

    private static EntityManager em;
    private TransactionStatus transaction;

    @BeforeAll
    static void demarrerLaBase() {
        em = SharedEntityManagerCreator.createSharedEntityManager(
                IntegrationPostgresDatabase.bean(EntityManagerFactory.class));
    }

    @BeforeEach
    void ouvrir() {
        transaction =
                IntegrationPostgresDatabase.transactionManager().getTransaction(new DefaultTransactionDefinition());
    }

    @AfterEach
    void annuler() {
        EspionDePlans.arreter();
        IntegrationPostgresDatabase.transactionManager().rollback(transaction);
    }

    @Test
    @Timeout(120) // une soixantaine de requêtes, chacune expliquée
    void les_requetes_filtrees_sur_la_cle_ne_parcourent_que_les_partitions_de_la_periode() throws IOException {
        SalesRepository sales = IntegrationPostgresDatabase.bean(SalesRepository.class);
        SalesLineRepository salesLine = IntegrationPostgresDatabase.bean(SalesLineRepository.class);
        ThirdPartySaleLineRepository tpsl = IntegrationPostgresDatabase.bean(ThirdPartySaleLineRepository.class);
        CommandeRepository commande = IntegrationPostgresDatabase.bean(CommandeRepository.class);
        OrderLineRepository orderLine = IntegrationPostgresDatabase.bean(OrderLineRepository.class);
        FactureTiersPayantRepository facture = IntegrationPostgresDatabase.bean(FactureTiersPayantRepository.class);
        PaymentTransactionRepository paiement = IntegrationPostgresDatabase.bean(PaymentTransactionRepository.class);
        InventoryTransactionRepository mouvement =
                IntegrationPostgresDatabase.bean(InventoryTransactionRepository.class);

        Set<Integer> periode = Set.of(ANNEE);
        Set<Integer> depuis = DEPUIS_LA_PERIODE;
        Set<Integer> jusqua = JUSQUA_LA_PERIODE;
        LocalDateTime debutHeure = DEBUT.atStartOfDay();
        LocalDateTime finHeure = FIN.atTime(23, 59);
        OrderStatut statutCommande = OrderStatut.values()[0];

        List<Cas> cas = List.of(
                // ── Ventes ────────────────────────────────────────────────────────────
                new Cas(
                        "Sales.findOneWithEagerSalesLines",
                        Attente.ELAGUEE,
                        periode,
                        () -> sales.findOneWithEagerSalesLines(1L, DEBUT)),
                new Cas("Sales.findSaleInfoById", Attente.ELAGUEE, periode, () -> sales.findSaleInfoById(1L, DEBUT)),
                new Cas(
                        "Sales.findAll(between)",
                        Attente.ELAGUEE,
                        periode,
                        () -> sales.findAll(sales.between(DEBUT, FIN))),
                new Cas("Sales.findAll(toDay)", Attente.ELAGUEE, periode, () -> sales.findAll(sales.toDay())),
                // Ventes en attente visibles : la veille et le jour, bornes explicites sur sale_date.
                new Cas(
                        "Sales.findAll(enAttenteVisible)",
                        Attente.ELAGUEE,
                        periode,
                        () -> sales.findAll(sales.enAttenteVisible(DEBUT, DEBUT.atStartOfDay()))),
                new Cas(
                        "Sales.findVentesRecentesByCaissier",
                        Attente.ELAGUEE,
                        periode,
                        () -> sales.findVentesRecentesByCaissier("admin")),
                new Cas(
                        "Sales.findSalesEncaissementsForCaisse",
                        Attente.ELAGUEE,
                        periode,
                        () -> sales.findSalesEncaissementsForCaisse(1)),
                new Cas(
                        "Sales.findDifferesARelancer (<= aujourd'hui)",
                        Attente.ELAGUEE,
                        jusqua,
                        sales::findDifferesARelancer),
                new Cas(
                        "fn sales_summary_json",
                        Attente.ELAGUEE,
                        periode,
                        () -> sales.fetchSalesSummary(DEBUT, FIN, STATUTS, CA, false)),
                new Cas(
                        "fn rapport_activite_vente_report",
                        Attente.ELAGUEE,
                        periode,
                        () -> sales.getChiffreAffaire(DEBUT, FIN, STATUTS, CA, false, false)),
                new Cas(
                        "fn sales_summary_by_type_json",
                        Attente.ELAGUEE,
                        periode,
                        () -> sales.fetchSalesSummaryByTypeVente(DEBUT, FIN, STATUTS, CA)),
                new Cas(
                        "fn sales_balance",
                        Attente.ELAGUEE,
                        periode,
                        () -> sales.fetchSalesBalance(DEBUT, FIN, STATUTS, CA, false, "TTC")),
                new Cas(
                        "fn sales_tva_report",
                        Attente.ELAGUEE,
                        periode,
                        () -> sales.fetchSalesTvaReport(DEBUT, FIN, STATUTS, CA, false, "TTC")),
                new Cas(
                        "fn sales_tva_report_journalier",
                        Attente.ELAGUEE,
                        periode,
                        () -> sales.fetchSalesTvaReportJournalier(DEBUT, FIN, STATUTS, CA, false, "TTC")),
                new Cas(
                        "fn tableau_pharmacien_report",
                        Attente.ELAGUEE,
                        periode,
                        () -> sales.fetchTableauPharmacienReport(DEBUT, FIN, STATUTS, CA, false, "TTC")),
                new Cas(
                        "fn tableau_pharmacien_month_report",
                        Attente.ELAGUEE,
                        periode,
                        () -> sales.fetchTableauPharmacienReportMensuel(DEBUT, FIN, STATUTS, CA, false, "TTC")),
                new Cas(
                        "fn fetch_product_quantity_sold_json",
                        Attente.ELAGUEE,
                        periode,
                        () -> sales.fetchProductQuantitySold(DEBUT, FIN)),
                new Cas(
                        "Sales.findAll(filterByPeriode updatedAt)",
                        Attente.AUTRE_DATE,
                        periode,
                        () -> sales.findAll(sales.filterByPeriode(debutHeure, finHeure))),
                new Cas(
                        "Sales.findByNumberTransaction",
                        Attente.SANS_FILTRE,
                        periode,
                        () -> sales.findByNumberTransaction("X")),
                new Cas(
                        "Sales.getDiffereSoldeByCustomerId",
                        Attente.SANS_FILTRE,
                        periode,
                        () -> sales.getDiffereSoldeByCustomerId(1)),
                new Cas(
                        "Sales.getClientDiffere",
                        Attente.SANS_FILTRE,
                        periode,
                        () -> sales.getClientDiffere(PageRequest.of(0, 10))),
                // ── Lignes de vente ───────────────────────────────────────────────────
                new Cas(
                        "SalesLine.getHistoriqueVenteMensuelleSummary",
                        Attente.ELAGUEE,
                        periode,
                        () -> salesLine.getHistoriqueVenteMensuelleSummary(1, DEBUT, FIN, Set.of("CLOSED"))),
                new Cas(
                        "SalesLine.findAll(filterByPeriode)",
                        Attente.ELAGUEE,
                        periode,
                        () -> salesLine.findAll(salesLine.filterByPeriode(DEBUT, FIN))),
                new Cas(
                        "SalesLine.findProduitsAchetes (>= depuis)",
                        Attente.ELAGUEE,
                        depuis,
                        () -> salesLine.findProduitsAchetes(1, SalesStatut.CLOSED, DEBUT)),
                new Cas(
                        "fn get_historique_vente",
                        Attente.ELAGUEE,
                        periode,
                        () -> salesLine.getHistoriqueVente(1, DEBUT, FIN, STATUTS, CA, 0, 10)),
                new Cas(
                        "fn get_product_sales_summary_monthly",
                        Attente.ELAGUEE,
                        periode,
                        () -> salesLine.getHistoriqueVenteMensuelle(DEBUT, FIN, STATUTS, CA, 1)),
                new Cas(
                        "fn get_product_sales_summary",
                        Attente.ELAGUEE,
                        periode,
                        () -> salesLine.getHistoriqueVenteSummary(DEBUT, FIN, STATUTS, CA, 1, 0)),
                new Cas(
                        "SalesLine.findLastUpdatedAtByProduitIdAndSalesStatut",
                        Attente.SANS_FILTRE,
                        periode,
                        () -> salesLine.findLastUpdatedAtByProduitIdAndSalesStatut(1, "CLOSED")),
                // ── Tiers payant ──────────────────────────────────────────────────────
                new Cas(
                        "TPSL.countByNumBonAndClientTiersPayantId (>= jour)",
                        Attente.ELAGUEE,
                        depuis,
                        () -> tpsl.countThirdPartySaleLineByNumBonAndClientTiersPayantId(
                                "B", 1, SalesStatut.CLOSED, DEBUT, DEBUT)),
                new Cas(
                        "TPSL.countByNumBonAndClientTiersPayantIdAndSaleId (>= jour)",
                        Attente.ELAGUEE,
                        depuis,
                        () -> tpsl.countThirdPartySaleLineByNumBonAndClientTiersPayantIdAndSaleId(
                                "B", 1L, 1, SalesStatut.CLOSED, DEBUT, DEBUT)),
                new Cas(
                        "TPSL.findFirstByClientTiersPayantIdAndSaleIdAndSaleSaleDate",
                        Attente.ELAGUEE,
                        periode,
                        () -> tpsl.findFirstByClientTiersPayantIdAndSaleIdAndSaleSaleDate(1, 1L, DEBUT)),
                new Cas(
                        "TPSL.findAll(periodeCriteria)",
                        Attente.ELAGUEE,
                        periode,
                        () -> tpsl.findAll(tpsl.periodeCriteria(DEBUT, FIN))),
                new Cas(
                        "Facture.findByStatutInAndInvoiceDateBetween",
                        Attente.ELAGUEE,
                        periode,
                        () -> facture.findByStatutInAndInvoiceDateBetween(List.of(InvoiceStatut.values()), DEBUT, FIN)),
                // ── Commandes ─────────────────────────────────────────────────────────
                new Cas(
                        "Commande.findAll(between orderDate)",
                        Attente.ELAGUEE,
                        periode,
                        () -> commande.findAll(commande.between(DEBUT, FIN))),
                new Cas(
                        "Commande.countByTypeAndOrderDate",
                        Attente.ELAGUEE,
                        periode,
                        () -> commande.countByTypeAndOrderDate(TypeDeliveryReceipt.values()[0], DEBUT)),
                new Cas(
                        "Commande.fetchAchats (page, receiptDate)",
                        Attente.AUTRE_DATE,
                        periode,
                        () -> commande.fetchAchats(DEBUT, FIN, statutCommande, PageRequest.of(0, 10))),
                new Cas(
                        "Commande.fetchAchats (total, receiptDate)",
                        Attente.AUTRE_DATE,
                        periode,
                        () -> commande.fetchAchats(DEBUT, FIN, statutCommande)),
                new Cas(
                        "Commande.fetchAllReceipts (>= limite)",
                        Attente.ELAGUEE,
                        depuis,
                        () -> commande.fetchAllReceipts("x", DEBUT, statutCommande, PageRequest.of(0, 10))),
                new Cas(
                        "Commande.fetchStatsService (>= depuis)",
                        Attente.ELAGUEE,
                        depuis,
                        () -> commande.fetchStatsService(1, DEBUT)),
                new Cas(
                        "fn tableau_pharmacien_commandes_report (receiptDate)",
                        Attente.AUTRE_DATE,
                        periode,
                        () -> commande.fetchTableauPharmacienReport(DEBUT, FIN, "CLOSED")),
                new Cas(
                        "fn tableau_pharmacien_commandes_mois_report (receiptDate)",
                        Attente.AUTRE_DATE,
                        periode,
                        () -> commande.fetchTableauPharmacienReportMensuel(DEBUT, FIN, "CLOSED")),
                new Cas(
                        "Commande.findUnpaidCommandesApByPeriod (receiptDate)",
                        Attente.AUTRE_DATE,
                        periode,
                        () -> commande.findUnpaidCommandesApByPeriod(
                                EnumSet.of(OrderStatut.CLOSED), PaimentStatut.PAID, DEBUT, FIN)),
                new Cas(
                        "Commande.findUnpaidCommandesApByPeriod (sans dates)",
                        Attente.SANS_FILTRE,
                        periode,
                        () -> commande.findUnpaidCommandesApByPeriod(
                                EnumSet.of(OrderStatut.CLOSED), PaimentStatut.PAID, null, null)),
                new Cas(
                        "Commande.findUnpaidCommandesApByFournisseurAndPeriod (receiptDate)",
                        Attente.AUTRE_DATE,
                        periode,
                        () -> commande.findUnpaidCommandesApByFournisseurAndPeriod(
                                EnumSet.of(OrderStatut.CLOSED), PaimentStatut.PAID, 1, DEBUT, FIN)),
                new Cas(
                        "Commande.sumCaByFournisseur (receiptDate)",
                        Attente.AUTRE_DATE,
                        periode,
                        () -> commande.sumCaByFournisseur(statutCommande, DEBUT, FIN, null)),
                new Cas(
                        "Commande.findAll(dateReceiptBetween)",
                        Attente.AUTRE_DATE,
                        periode,
                        () -> commande.findAll(commande.dateReceiptBetween(DEBUT, FIN))),
                new Cas(
                        "Commande.findUnpaidCommandesAp",
                        Attente.SANS_FILTRE,
                        periode,
                        () -> commande.findUnpaidCommandesAp(EnumSet.of(OrderStatut.CLOSED), PaimentStatut.PAID)),
                // ── Lignes de commande ────────────────────────────────────────────────
                new Cas(
                        "OrderLine.findDetailAllByCommandeIdAndCommandeOrderDate",
                        Attente.ELAGUEE,
                        periode,
                        () -> orderLine.findDetailAllByCommandeIdAndCommandeOrderDate(1, DEBUT)),
                new Cas(
                        "OrderLine.findAllByIdInAndOrderDate",
                        Attente.ELAGUEE,
                        periode,
                        () -> orderLine.findAllByIdInAndOrderDate(Set.of(1), DEBUT)),
                new Cas(
                        "OrderLine.getHistoriqueAchat",
                        Attente.ELAGUEE,
                        periode,
                        () -> orderLine.getHistoriqueAchat(1, DEBUT, FIN, "CLOSED", PageRequest.of(0, 10))),
                new Cas(
                        "OrderLine.getHistoriqueAchatSummary",
                        Attente.ELAGUEE,
                        periode,
                        () -> orderLine.getHistoriqueAchatSummary(1, DEBUT, FIN, "CLOSED")),
                new Cas(
                        "fn get_product_order_summary_monthly",
                        Attente.ELAGUEE,
                        periode,
                        () -> orderLine.getHistoriqueAchatMensuelle(DEBUT, FIN, "CLOSED", 1)),
                new Cas(
                        "OrderLine.countCommandesEnvoyeesEnAttente (> rétention)",
                        Attente.ELAGUEE,
                        depuis,
                        () -> orderLine.countCommandesEnvoyeesEnAttente(1, DEBUT)),
                new Cas(
                        "OrderLine.findProduitIdsWithCommandes (> rétention)",
                        Attente.ELAGUEE,
                        depuis,
                        () -> orderLine.findProduitIdsWithCommandes(
                                Set.of(1), EnumSet.allOf(OrderStatut.class), DEBUT)),
                new Cas(
                        "OrderLine.findPendingQtyByProduitIds",
                        Attente.SANS_FILTRE,
                        periode,
                        () -> orderLine.findPendingQtyByProduitIds(Set.of(1))),
                // ── Caisse ────────────────────────────────────────────────────────────
                new Cas(
                        "Payment.findMouvementsCaisse",
                        Attente.ELAGUEE,
                        periode,
                        () -> paiement.findMouvementsCaisse(DEBUT, FIN)),
                new Cas(
                        "Payment.findMouvementsCaisseGroupBYModeReglement",
                        Attente.ELAGUEE,
                        periode,
                        () -> paiement.findMouvementsCaisseGroupBYModeReglement(DEBUT, FIN)),
                new Cas(
                        "Payment.findAll(filterByPeriode LocalDate)",
                        Attente.ELAGUEE,
                        periode,
                        () -> paiement.findAll(paiement.filterByPeriode(DEBUT, FIN))),
                new Cas(
                        "Payment.findAll(filterByPeriode createdAt)",
                        Attente.AUTRE_DATE,
                        periode,
                        () -> paiement.findAll(paiement.filterByPeriode(debutHeure, finHeure))),
                // ── Mouvements de stock ───────────────────────────────────────────────
                new Cas(
                        "fn get_product_movements_by_period",
                        Attente.ELAGUEE,
                        periode,
                        () -> mouvement.fetchMouvementProduit(1, 1, DEBUT, FIN, null)),
                new Cas(
                        "InventoryTransaction.fetchLastDateByTypeAndProduitId",
                        Attente.SANS_FILTRE,
                        periode,
                        () -> mouvement.fetchLastDateByTypeAndProduitId(MouvementProduit.values()[0], 1)));

        // -Despion.cas=<fragment> : ne rejouer que les cas dont le nom le contient.
        String filtre = System.getProperty("espion.cas");
        if (filtre != null) {
            cas = cas.stream().filter(c -> c.nom().contains(filtre)).toList();
        }
        EspionDePlans.demarrer();
        List<Resultat> resultats = new ArrayList<>();
        int numero = 0;
        for (Cas c : cas) {
            String debut = "espion:debut:" + (++numero) + ":" + System.nanoTime();
            String fin = "espion:fin:" + numero + ":" + System.nanoTime();
            String erreur = null;
            em.createNativeQuery("SAVEPOINT cas").executeUpdate();
            em.createNativeQuery(EspionDePlans.baliser(debut)).executeUpdate();
            try {
                c.appel().run();
                em.flush();
                // auto_explain n'écrit un plan qu'à la fermeture du portail : on les ferme tous avant la balise.
                em.createNativeQuery("CLOSE ALL").executeUpdate();
                em.createNativeQuery("RELEASE SAVEPOINT cas").executeUpdate();
            } catch (RuntimeException e) {
                erreur = racine(e);
                em.clear();
                em.createNativeQuery("ROLLBACK TO SAVEPOINT cas").executeUpdate();
            }
            em.createNativeQuery(EspionDePlans.baliser(fin)).executeUpdate();
            List<EspionDePlans.Plan> plans = EspionDePlans.plansEntre(debut, fin);
            resultats.add(new Resultat(c, plans, erreur, violations(c, plans)));
        }

        Path rapport = ecrireRapport(resultats);
        List<String> erreurs = resultats.stream()
                .filter(r -> r.erreur() != null)
                .map(r -> r.cas().nom() + " : " + r.erreur())
                .toList();
        List<String> nonElaguees = resultats.stream()
                .filter(r -> r.cas().attente() == Attente.ELAGUEE && r.erreur() == null)
                .filter(r -> r.plans().isEmpty() || !r.violations().isEmpty())
                .map(r -> r.cas().nom() + " : "
                        + (r.plans().isEmpty() ? "aucun plan relevé" : String.join(" ; ", r.violations())))
                .toList();
        assertThat(erreurs).as("Requêtes en erreur (rapport : %s)", rapport).isEmpty();
        assertThat(nonElaguees)
                .as("Requêtes filtrées sur la clé de partition qui parcourent d'autres années (rapport : %s)", rapport)
                .isEmpty();
    }

    /** Partitions parcourues hors des années autorisées, une entrée par table et par requête fautive. */
    private static List<String> violations(Cas cas, List<EspionDePlans.Plan> plans) {
        Map<String, Set<Integer>> bornes = BORNES_PAR_TABLE.getOrDefault(cas.nom(), Map.of());
        List<String> violations = new ArrayList<>();
        for (EspionDePlans.Plan plan : plans) {
            plan.parcourues().forEach((table, partitions) -> {
                Set<Integer> autorisees = bornes.getOrDefault(table, cas.annees());
                List<String> hors = partitions.stream()
                        .filter(p -> !autorisees.contains(annee(p)))
                        .toList();
                if (!hors.isEmpty()) {
                    violations.add(table + " → " + hors + " dans « " + abreger(plan.requete()) + " »");
                }
            });
        }
        return violations;
    }

    /** Année d'une partition ({@code sales_2026} → 2026), -1 pour une table non partitionnée lue en entier. */
    private static int annee(String partition) {
        String suffixe = partition.substring(partition.lastIndexOf('_') + 1);
        return suffixe.chars().allMatch(Character::isDigit) ? Integer.parseInt(suffixe) : -1;
    }

    private static Path ecrireRapport(List<Resultat> resultats) throws IOException {
        StringBuilder sb = new StringBuilder("# Exploitation du partitionnement\n\n");
        sb.append("Période interrogée : ")
                .append(DEBUT)
                .append(" → ")
                .append(FIN)
                .append(". Partitions présentes : ")
                .append(ANNEE - 1)
                .append(", ")
                .append(ANNEE)
                .append(", ")
                .append(ANNEE + 1)
                .append(".\n\n");
        sb.append(
                "| Requête | Attente | Verdict | Partitions parcourues | Bornes particulières |\n|---|---|---|---|---|\n");
        for (Resultat r : resultats) {
            Map<String, TreeSet<String>> union = new TreeMap<>();
            r.plans()
                    .forEach(p -> p.parcourues()
                            .forEach((t, s) -> union.computeIfAbsent(t, k -> new TreeSet<>())
                                    .addAll(s)));
            String verdict = r.erreur() != null
                    ? "ERREUR"
                    : r.plans().isEmpty() ? "aucun plan" : r.violations().isEmpty() ? "élaguée" : "NON élaguée";
            sb.append("| ")
                    .append(r.cas().nom())
                    .append(" | ")
                    .append(r.cas().attente())
                    .append(" | ")
                    .append(verdict)
                    .append(" | ")
                    .append(
                            r.erreur() != null
                                    ? r.erreur().replace('|', '/')
                                    : union.entrySet().stream()
                                            .map(e -> e.getKey() + ": "
                                                    + e.getValue().stream()
                                                            .map(p -> p.substring(p.lastIndexOf('_') + 1))
                                                            .collect(Collectors.joining(",")))
                                            .collect(Collectors.joining(" ; ")))
                    .append(" | ")
                    .append(BORNES_PAR_TABLE.getOrDefault(r.cas().nom(), Map.of()).entrySet().stream()
                            .map(e -> e.getKey() + " : " + libelle(e.getValue()))
                            .sorted()
                            .collect(Collectors.joining(" ; ")))
                    .append(" |\n");
        }
        sb.append("\n## Détail des requêtes non élaguées\n\n");
        for (Resultat r : resultats) {
            if (!r.violations().isEmpty()) {
                sb.append("### ")
                        .append(r.cas().nom())
                        .append(" (")
                        .append(r.cas().attente())
                        .append(")\n\n");
                Map<String, Boolean> vus = new LinkedHashMap<>();
                r.violations().forEach(v -> vus.putIfAbsent(v, true));
                vus.keySet().forEach(v -> sb.append("- ").append(v).append('\n'));
                sb.append('\n');
            }
        }
        Path fichier = Path.of("target", "partitionnement-rapport.md");
        Files.createDirectories(fichier.getParent());
        Files.writeString(fichier, sb.toString());
        System.out.println(sb);
        return fichier.toAbsolutePath();
    }

    private static String libelle(Set<Integer> annees) {
        if (annees.equals(DEPUIS_LA_PERIODE)) {
            return "borne basse seule";
        }
        if (annees.equals(JUSQUA_LA_PERIODE)) {
            return "borne haute seule";
        }
        return annees.toString();
    }

    private static String abreger(String requete) {
        String uneLigne = requete.replaceAll("\\s+", " ").trim();
        return uneLigne.length() > 220 ? uneLigne.substring(0, 220) + "…" : uneLigne;
    }

    private static String racine(Throwable e) {
        Throwable t = e;
        while (t.getCause() != null && t.getCause() != t) {
            t = t.getCause();
        }
        String message = String.valueOf(t.getMessage()).replaceAll("\\s+", " ");
        return t.getClass().getSimpleName() + ": " + (message.length() > 200 ? message.substring(0, 200) : message);
    }
}
