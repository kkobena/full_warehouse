package com.kobe.warehouse.service;

import com.kobe.warehouse.domain.Magasin;
import com.kobe.warehouse.domain.enumeration.StockAlertType;
import com.kobe.warehouse.domain.enumeration.TypeMagasin;
import com.kobe.warehouse.repository.MagasinRepository;
import com.kobe.warehouse.repository.SemoisSuggestionViewRepository;
import com.kobe.warehouse.service.ap.AccountsPayableService;
import com.kobe.warehouse.service.dto.DashboardAlertCountDTO;
import com.kobe.warehouse.service.report.StockAlertReportService;
import com.kobe.warehouse.service.scheduler.MaterializedViewRefreshService;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.Query;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.cache.annotation.CachePut;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Service for retrieving dashboard alert counts for pharmacy management
 */
@Service
@Transactional(readOnly = true)
public class DashboardAlertService {

    /** Nom du cache des compteurs : vidé aussi quand `mv_stock_alerts` est rafraîchie. */
    public static final String CACHE_COMPTEURS = "dashboardAlertCounts";

    /**
     * Ruptures et péremptions viennent de `mv_stock_alerts`, rafraîchie tous les quarts d'heure. Une
     * vérification à la demande la rafraîchit, mais au plus une fois par minute pour toute l'officine :
     * dix postes qui cliquent ensemble ne lancent pas dix rafraîchissements.
     */
    private static final Duration INTERVALLE_MIN_RAFRAICHISSEMENT_VUE = Duration.ofMinutes(1);

    private static final String VUE_ALERTES_STOCK = "mv_stock_alerts";

    private static final Logger LOG = LoggerFactory.getLogger(DashboardAlertService.class);

    @PersistenceContext
    private EntityManager entityManager;

    private final StockAlertReportService stockAlertReportService;
    private final SemoisSuggestionViewRepository semoisSuggestionViewRepository;
    private final AccountsPayableService accountsPayableService;
    private final MagasinRepository magasinRepository;
    private final MaterializedViewRefreshService materializedViewRefreshService;
    private final AtomicReference<Instant> dernierRafraichissementVue = new AtomicReference<>(Instant.EPOCH);

    public DashboardAlertService(
            StockAlertReportService stockAlertReportService,
            SemoisSuggestionViewRepository semoisSuggestionViewRepository,
            AccountsPayableService accountsPayableService,
            MagasinRepository magasinRepository,
            MaterializedViewRefreshService materializedViewRefreshService) {
        this.stockAlertReportService = stockAlertReportService;
        this.semoisSuggestionViewRepository = semoisSuggestionViewRepository;
        this.accountsPayableService = accountsPayableService;
        this.magasinRepository = magasinRepository;
        this.materializedViewRefreshService = materializedViewRefreshService;
    }

    /**
     * Compteurs d'alertes des badges, de la cloche et de l'accueil. Gardés en cache une minute
     * (`CacheConfiguration`), et vidés à chaque rafraîchissement de `mv_stock_alerts`.
     */
    @Cacheable(value = CACHE_COMPTEURS, unless = "#result == null")
    public DashboardAlertCountDTO getAlertCounts() {
        return calculerCompteurs();
    }

    /**
     * « Vérifier maintenant » : recalcule les compteurs sans passer par le cache, après avoir
     * rafraîchi `mv_stock_alerts` (au plus une fois par minute), et remet le résultat en cache pour
     * les autres postes.
     *
     * <p>Hors transaction : le rafraîchissement de la vue doit être validé avant le comptage, sinon
     * le comptage lirait l'ancien contenu. `refreshView` ouvre et valide sa propre transaction.
     */
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    @CachePut(value = CACHE_COMPTEURS, key = "T(org.springframework.cache.interceptor.SimpleKey).EMPTY")
    public DashboardAlertCountDTO verifierMaintenant() {
        Instant maintenant = Instant.now();
        Instant dernier = dernierRafraichissementVue.get();
        if (Duration.between(dernier, maintenant).compareTo(INTERVALLE_MIN_RAFRAICHISSEMENT_VUE) >= 0
                && dernierRafraichissementVue.compareAndSet(dernier, maintenant)) {
            try {
                materializedViewRefreshService.refreshView(VUE_ALERTES_STOCK);
            } catch (RuntimeException e) {
                // La vue garde son contenu précédent : les autres compteurs restent à jour.
                LOG.warn("Rafraîchissement de {} à la demande impossible", VUE_ALERTES_STOCK, e);
            }
        }
        return calculerCompteurs();
    }

    private DashboardAlertCountDTO calculerCompteurs() {
        // Get stock alerts counts (péremptions, ruptures)
        Map<StockAlertType, Long> stockAlertCounts = stockAlertReportService.getStockAlertsCount();

        Long peremptionCount = stockAlertCounts.getOrDefault(StockAlertType.PEREMPTION, 0L);
        Long ruptureCount = stockAlertCounts.getOrDefault(StockAlertType.RUPTURE, 0L);
        // Un produit périmé encore en stock ne se traite pas comme un produit qui périme dans deux mois :
        // le premier se retire du rayon aujourd'hui, le second s'écoule.
        long perimeCount = stockAlertReportService.compterPerimes();
        ContextePeremption contexte = calculerContextePeremption();

        // Get recent stock entries count (last 24 hours)
        Long entreeCount = getRecentStockEntriesCount();

        // Get recent adjustments count (last 24 hours)
        Long ajustementCount = getRecentAdjustmentsCount();

        // Get recent price modifications count (last 24 hours)
        Long prixModifCount = getRecentPriceModificationsCount();

        // Get SEMOIS urgent products count (rupture + sous seuil — produits à commander)
        Long urgentCount = getUrgentProductsCount();

        // Factures tiers-payant dont l'échéance de règlement est dépassée
        Long facturationOverdueCount = getFacturationOverdueCount();

        // Commandes fournisseurs dont l'échéance de paiement AP est dépassée
        Long comptesFournisseursOverdueCount = accountsPayableService.countOverdue();

        return new DashboardAlertCountDTO(
                peremptionCount,
                ruptureCount,
                entreeCount,
                ajustementCount,
                prixModifCount,
                urgentCount,
                facturationOverdueCount,
                comptesFournisseursOverdueCount,
                perimeCount,
                contexte.valeurPerimes(),
                contexte.perimesClasseA(),
                contexte.valeurProches(),
                contexte.prochesClasseA());
    }

    private record ContextePeremption(
            long valeurPerimes, long perimesClasseA, long valeurProches, long prochesClasseA) {}

    /**
     * Ce qui donne du poids aux deux alertes de péremption : l'argent immobilisé et les produits
     * qui comptent.
     *
     * <ul>
     *   <li>Produits : ceux de `mv_stock_alerts` en alerte de péremption, ceux-là mêmes que comptent
     *       les pastilles — périmés si leur lot le plus proche est passé, proches sinon. La classe A
     *       compte les classes `A_PLUS` et `A` de `produit.classe_criticite`.</li>
     *   <li>Valeur : par lot, au prix d'achat du lot. Un lot passé pèse dans les périmés, un lot qui
     *       expire avant trois mois dans les proches — un produit peut avoir l'un et l'autre.</li>
     * </ul>
     */
    private ContextePeremption calculerContextePeremption() {
        String sql = """
                WITH alertes AS (SELECT a.produit_id, a.expiry_date < CURRENT_DATE AS perime
                                 FROM mv_stock_alerts a
                                 WHERE a.alert_type = 'PEREMPTION'),
                     valeurs AS (SELECT
                                   COALESCE(SUM(l.current_quantity::numeric * l.prixachat)
                                            FILTER (WHERE l.expiry_date < CURRENT_DATE), 0) AS valeur_perimes,
                                   COALESCE(SUM(l.current_quantity::numeric * l.prixachat)
                                            FILTER (WHERE l.expiry_date >= CURRENT_DATE), 0) AS valeur_proches
                                 FROM lot l
                                 JOIN alertes a ON a.produit_id = l.produit_id
                                 WHERE l.statut = 'AVAILABLE'
                                   AND l.current_quantity > 0
                                   AND l.expiry_date < CURRENT_DATE + INTERVAL '3 months'),
                     classes AS (SELECT
                                   COUNT(*) FILTER (WHERE a.perime) AS perimes_classe_a,
                                   COUNT(*) FILTER (WHERE NOT a.perime) AS proches_classe_a
                                 FROM alertes a
                                 JOIN produit p ON p.id = a.produit_id
                                 WHERE p.classe_criticite IN ('A_PLUS', 'A'))
                SELECT v.valeur_perimes, c.perimes_classe_a, v.valeur_proches, c.proches_classe_a
                FROM valeurs v CROSS JOIN classes c
                """;
        Object[] ligne = (Object[]) entityManager.createNativeQuery(sql).getSingleResult();
        return new ContextePeremption(enLong(ligne[0]), enLong(ligne[1]), enLong(ligne[2]), enLong(ligne[3]));
    }

    private static long enLong(Object valeur) {
        return valeur instanceof Number n ? Math.round(n.doubleValue()) : 0L;
    }

    /**
     * Count SEMOIS urgent products (rupture + sous seuil = stock_actuel < stock_objectif, vmm > 0)
     * Uses v_semois_suggestion view via repository
     */
    private Long getUrgentProductsCount() {
        try {
            Long count = semoisSuggestionViewRepository.countUrgentProducts(idDeLOfficine());
            return count != null ? count : 0L;
        } catch (Exception e) {
            return 0L;
        }
    }

    /**
     * Magasin que cette pastille décrit : l'officine.
     *
     * <p>Depuis V2.1.55 la vue tient une ligne par (produit, magasin) ; compter sans magasin
     * additionnerait l'officine et la parapharmacie en un chiffre qui ne décrit ni l'une ni
     * l'autre.
     *
     * <p>Faire suivre la pastille au magasin de l'utilisateur connecté serait un autre choix —
     * défendable, mais c'en est un, et il ne change rien tant que tous les comptes sont à
     * l'officine. Il n'est pas fait ici en passant.
     */
    private Integer idDeLOfficine() {
        return magasinRepository
                .findFirstByTypeMagasinOrderByIdAsc(TypeMagasin.OFFICINE)
                .map(Magasin::getId)
                .orElse(null);
    }

    /**
     * Count stock entries from the last 24 hours
     * Uses InventoryTransaction table with mouvement_type = 'ENTREE_STOCK'
     */
    private Long getRecentStockEntriesCount() {
        LocalDate yesterday = LocalDate.now().minusDays(1);

        String sql = "SELECT COUNT(DISTINCT it.entity_id) " + "FROM inventory_transaction it "
                + "WHERE it.transaction_date >= :yesterday "
                + "AND it.mouvement_type = 'ENTREE_STOCK'";

        Query query = entityManager.createNativeQuery(sql);
        query.setParameter("yesterday", yesterday);

        Number result = (Number) query.getSingleResult();
        return result != null ? result.longValue() : 0L;
    }

    /**
     * Count stock adjustments from the last 24 hours
     * Uses InventoryTransaction table with mouvement_type IN ('AJUSTEMENT_IN', 'AJUSTEMENT_OUT')
     */
    private Long getRecentAdjustmentsCount() {
        LocalDate yesterday = LocalDate.now().minusDays(1);

        String sql = "SELECT COUNT(DISTINCT it.entity_id) " + "FROM inventory_transaction it "
                + "WHERE it.transaction_date >= :yesterday "
                + "AND it.mouvement_type IN ('AJUSTEMENT_IN', 'AJUSTEMENT_OUT')";

        Query query = entityManager.createNativeQuery(sql);
        query.setParameter("yesterday", yesterday);

        Number result = (Number) query.getSingleResult();
        return result != null ? result.longValue() : 0L;
    }

    /**
     * Count factures tiers-payant whose settlement deadline has passed.
     * Deadline = invoice_date + delai_reglement days (default 30 if not set).
     * Only NOT_PAID and PARTIALLY_PAID invoices are counted.
     */
    private Long getFacturationOverdueCount() {
        String sql = "SELECT COUNT(*) " + "FROM facture_tiers_payant f "
                + "LEFT JOIN tiers_payant tp ON tp.id = f.tiers_payant_id "
                + "WHERE f.statut IN ('NOT_PAID', 'PARTIALLY_PAID') "
                + "  AND f.invoice_date + make_interval(days => COALESCE(tp.delai_reglement, 30)) < CURRENT_DATE";

        Query query = entityManager.createNativeQuery(sql);
        Number result = (Number) query.getSingleResult();
        return result != null ? result.longValue() : 0L;
    }

    /**
     * Count price modifications at point of sale from the last 24 hours
     * Uses Logs table with transaction_type = 'MODIFICATION_PRIX_PRODUCT_A_LA_VENTE'
     */
    private Long getRecentPriceModificationsCount() {
        LocalDateTime yesterday = LocalDateTime.now().minusHours(24);

        String sql = "SELECT COUNT(*) " + "FROM logs l "
                + "WHERE l.created_at >= :yesterday "
                + "AND l.transaction_type = 'MODIFICATION_PRIX_PRODUCT_A_LA_VENTE'";

        Query query = entityManager.createNativeQuery(sql);
        query.setParameter("yesterday", yesterday);

        Number result = (Number) query.getSingleResult();
        return result != null ? result.longValue() : 0L;
    }
}
