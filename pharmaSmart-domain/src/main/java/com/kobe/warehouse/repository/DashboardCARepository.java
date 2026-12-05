package com.kobe.warehouse.repository;

import jakarta.persistence.EntityManager;
import java.time.LocalDate;
import java.util.List;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

@Repository
@Transactional(readOnly = true)
public class DashboardCARepository {

    private static final String CA_PAR_HEURE_SQL = "SELECT CAST(EXTRACT(HOUR FROM s.created_at) AS integer) AS heure,"
            + "  SUM(s.sales_amount - s.discount_amount) AS ca_net, COUNT(*) AS nb_transactions"
            + " FROM sales s"
            + " WHERE s.sale_date = :jour AND s.statut = 'CLOSED' AND s.canceled = false AND s.ca = 'CA'"
            + " GROUP BY 1 ORDER BY 1";

    private static final String DAILY_SUMMARY_SQL = "SELECT sale_date, nb_transactions, ca_total, ca_net,"
            + "  panier_moyen, cout_total, marge_brute, taux_marge_pct, nb_clients,"
            + "  montant_encaisse, montant_credit"
            + " FROM mv_dashboard_ca_daily"
            + " WHERE sale_date BETWEEN :startDate AND :endDate"
            + " ORDER BY sale_date DESC";

    /**
     * Agrégation d'une période à partir des journées qui la composent.
     *
     * <p>Le panier et le taux de marge sont <strong>recalculés</strong> sur les totaux, et non
     * moyennés depuis les colonnes journalières : {@code AVG(panier_moyen)} donnerait à une
     * journée de trois ventes le même poids qu'à une journée de quarante, et le panier du mois
     * s'écartait ainsi de près de 4 % du rapport qu'il prétend exprimer.
     *
     * <p>L'assiette est le CA <strong>net</strong>, celui-là même que la tuile affiche : le panier
     * qu'on y lit est donc exactement le CA affiché divisé par les transactions affichées. Les
     * colonnes {@code panier_moyen} et {@code taux_marge_pct} de la vue restent, elles, assises
     * sur le CA brut ; elles ne sont pas lues ici.
     *
     * <p>Le taux de marge se recalcule lui aussi sur le net, {@code ca_net - cout_total}, et
     * non depuis {@code marge_brute} : cette colonne retranche le coût d'achat du CA
     * <strong>brut</strong>, si bien que la remise accordée y passait pour de la marge et que
     * le taux, rapporté au CA net, se trouvait surévalué dès qu'une remise était consentie.
     */
    private static final String PERIOD_AGGREGATION_SQL =
            "SELECT COALESCE(SUM(ca_net), 0) AS ca," + "  COALESCE(SUM(nb_transactions), 0) AS nb_trans,"
                    + "  COALESCE(ROUND(SUM(ca_net)::numeric"
                    + "    / NULLIF(SUM(nb_transactions), 0), 2), 0) AS panier_moyen,"
                    + "  COALESCE(ROUND(100.0 * (SUM(ca_net) - SUM(cout_total))"
                    + "    / NULLIF(SUM(ca_net), 0), 2), 0) AS taux_marge"
                    + " FROM mv_dashboard_ca_daily"
                    + " WHERE sale_date BETWEEN :startDate AND :endDate";

    private static final String PAYMENT_METHODS_SQL =
            "SELECT payment_date, payment_method, payment_code, nb_payments," + "  montant_total, montant_moyen"
                    + " FROM mv_dashboard_ca_payment_methods"
                    + " WHERE payment_date BETWEEN :startDate AND :endDate"
                    + " ORDER BY montant_total DESC";

    private static final String PRODUCT_FAMILIES_SQL =
            "SELECT sale_date, famille, quantite_vendue, ca_total, cout_total,"
                    + "  marge_brute, taux_marge_pct, nb_lignes_vente"
                    + " FROM mv_dashboard_ca_product_families"
                    + " WHERE sale_date BETWEEN :startDate AND :endDate"
                    + " ORDER BY ca_total DESC";

    /**
     * Meilleures ventes d'une période.
     *
     * <p>{@code prix_moyen} est une moyenne <strong>non pondérée</strong> des prix unitaires
     * ligne à ligne, et c'est voulu : la colonne rapporte le prix de base pratiqué, non le prix
     * moyen réalisé. Pondérer par les quantités ({@code SUM(ca) / SUM(qty)}) laisserait une
     * grosse vente négociée tirer la moyenne vers elle et masquer le tarif habituel.
     *
     * <p>Ne pas l'aligner sur {@link #PERIOD_AGGREGATION_SQL}, qui a subi le traitement inverse.
     * Là-bas le panier moyen était une moyenne de moyennes journalières affichée à côté du CA
     * dont elle prétendait découler : la tuile se contredisait. Ici la colonne ne prétend pas
     * être le CA divisé par la quantité — elle répond à une autre question. Les deux formules se
     * ressemblent, leurs intentions non.
     */
    private static final String TOP_PRODUCTS_SQL =
            "SELECT :period AS mois, p.id, p.libelle," + "  COALESCE(fp.code_cip, '') AS code_cip,"
                    + "  COUNT(DISTINCT sl.sales_id) AS nb_ventes,"
                    + "  SUM(sl.quantity_requested) AS qty_vendue,"
                    + "  SUM(sl.sales_amount) AS ca,"
                    + "  AVG(sl.sales_amount / NULLIF(sl.quantity_requested, 0)) AS prix_moyen"
                    + " FROM sales s"
                    + " INNER JOIN sales_line sl ON sl.sales_id = s.id AND sl.sales_sale_date = s.sale_date"
                    + " INNER JOIN produit p ON sl.produit_id = p.id"
                    + " LEFT JOIN fournisseur_produit fp ON p.fournisseur_produit_principal_id = fp.id"
                    + " WHERE s.statut = 'CLOSED'"
                    + "   AND s.canceled = false"
                    + "   AND s.ca = 'CA'"
                    + "   AND s.sale_date BETWEEN :startDate AND :endDate AND sl.sale_date >= :startDate"
                    + " GROUP BY p.id, p.libelle, fp.code_cip"
                    + " ORDER BY ca DESC";

    private static final String BASKET_EVOLUTION_SQL = "SELECT" + "  CAST(EXTRACT(YEAR FROM sale_date) AS int) AS yr,"
            + "  CAST(EXTRACT(MONTH FROM sale_date) AS int) AS mo,"
            + "  CASE WHEN SUM(nb_transactions) > 0"
            + "       THEN ROUND(SUM(ca_net)::numeric / SUM(nb_transactions), 2)"
            + "       ELSE 0 END AS basket"
            + " FROM mv_dashboard_ca_daily"
            + " WHERE sale_date >= DATE_TRUNC('month', CURRENT_DATE) - INTERVAL '11 months'"
            + "   AND sale_date <= CURRENT_DATE"
            + " GROUP BY 1, 2"
            + " ORDER BY 1, 2";

    private static final String DETTE_FOURNISSEUR_SQL = "SELECT COALESCE(SUM(c.final_amount), 0) - COALESCE(("
            + "  SELECT SUM(pt.paid_amount) FROM payment_transaction pt"
            + "  WHERE pt.dtype = 'PaymentFournisseur'"
            + "    AND pt.commande_id IN ("
            + "      SELECT c2.id FROM commande c2"
            + "      WHERE c2.paiment_status != 'PAID' AND c2.order_status IN ('CLOSED')"
            + "    )"
            + "), 0)"
            + " FROM commande c"
            + " WHERE c.paiment_status != 'PAID' AND c.order_status IN ('CLOSED')";

    private static final String CREANCE_TP_SQL =
            "SELECT COALESCE(SUM(tpsl.montant - COALESCE(tpsl.montant_regle, 0)), 0)"
                    + " FROM third_party_sale_line tpsl"
                    + " WHERE tpsl.statut NOT IN ('PAID', 'DELETE')";

    private static final String NB_ECHEANCES_RETARD_SQL =
            "SELECT COUNT(*) FROM commande c JOIN fournisseur f ON c.fournisseur_id = f.id WHERE c.paiment_status != 'PAID' AND c.order_status = 'CLOSED' AND (COALESCE(c.receipt_date, c.order_date) + (COALESCE(f.jours_credit,  30) || ' days')::interval) < CURRENT_DATE";

    /**
     * Factures tiers payant non soldées dont l'échéance est dépassée — le compteur qui s'affiche
     * sous le montant des créances tiers payant.
     *
     * <p>La requête portait sur {@code sales} : elle comptait les ventes à crédit CLIENTS impayées
     * depuis plus de trente jours, une population sans rapport avec le montant affiché au-dessus.
     *
     * <p>L'échéance suit le délai de règlement de l'organisme, puis celui de son groupe, trente
     * jours à défaut — la règle du rapport de vieillissement des créances. Les factures filles
     * d'une facture groupée sont écartées, sans quoi une facture groupée compterait deux fois.
     */
    private static final String NB_FACTURES_IMPAYEES_SQL =
            "SELECT COUNT(*) FROM facture_tiers_payant f" + " LEFT JOIN tiers_payant tp ON tp.id = f.tiers_payant_id"
                    + " LEFT JOIN groupe_tiers_payant gtp ON gtp.id = f.groupe_tiers_payant_id"
                    + " WHERE f.statut IN ('NOT_PAID', 'PARTIALLY_PAID')"
                    + "   AND f.groupe_facture_tiers_payant_id IS NULL"
                    + "   AND (f.invoice_date + make_interval(days =>"
                    + "        COALESCE(tp.delai_reglement, gtp.delai_reglement, 30))) < CURRENT_DATE";

    private static final String REMISES_KPI_SQL = "SELECT" + "  COALESCE(SUM(sl.discount_amount), 0) AS total_remise,"
            + "  COALESCE(SUM(sl.sales_amount), 0) AS ca_apres_remise,"
            + "  ROUND(100.0 * COALESCE(SUM(sl.discount_amount), 0)"
            + "    / NULLIF(SUM(sl.sales_amount + sl.discount_amount), 0), 2) AS taux_remise,"
            + "  COUNT(DISTINCT CASE WHEN sl.discount_amount > 0 THEN sl.sales_id END) AS nb_ventes_avec_remise,"
            + "  COUNT(DISTINCT sl.sales_id) AS nb_ventes_total"
            + " FROM sales s"
            + " JOIN sales_line sl ON sl.sales_id = s.id AND sl.sales_sale_date = s.sale_date"
            + " WHERE s.statut = 'CLOSED' AND s.canceled = false AND s.ca = 'CA'"
            + "   AND s.sale_date BETWEEN :startDate AND :endDate AND sl.sale_date >= :startDate";

    private static final String REMISES_TOP_PRODUCTS_SQL =
            "SELECT p.libelle," + "  COALESCE(SUM(sl.discount_amount), 0) AS montant_remise,"
                    + "  COUNT(DISTINCT sl.sales_id) AS nb_ventes"
                    + " FROM sales s"
                    + " JOIN sales_line sl ON sl.sales_id = s.id AND sl.sales_sale_date = s.sale_date"
                    + " JOIN produit p ON sl.produit_id = p.id"
                    + " WHERE s.statut = 'CLOSED' AND s.canceled = false AND s.ca = 'CA'"
                    + "   AND sl.discount_amount > 0"
                    + "   AND s.sale_date BETWEEN :startDate AND :endDate AND sl.sale_date >= :startDate"
                    + " GROUP BY p.id, p.libelle"
                    + " ORDER BY montant_remise DESC";

    private static final String SALES_BY_STAFF_SQL = "SELECT u.id,"
            + "  COALESCE(NULLIF(TRIM(CONCAT(u.first_name, ' ', u.last_name)), ''), u.login) AS vendeur_nom,"
            + "  COUNT(DISTINCT s.id) AS nombre_ventes,"
            + "  COALESCE(SUM(sl.sales_amount), 0) AS montant_total,"
            + "  CASE WHEN COUNT(DISTINCT s.id) > 0"
            + "    THEN COALESCE(SUM(sl.sales_amount), 0) / COUNT(DISTINCT s.id)"
            + "    ELSE 0 END AS ticket_moyen,"
            + "  ROUND(100.0 * COALESCE(SUM(sl.discount_amount), 0)"
            + "    / NULLIF(SUM(sl.sales_amount + sl.discount_amount), 0), 2) AS taux_remise"
            + " FROM sales s"
            + " JOIN app_user u ON s.seller_id = u.id"
            + " JOIN sales_line sl ON sl.sales_id = s.id AND sl.sales_sale_date = s.sale_date"
            + " WHERE s.statut = 'CLOSED' AND s.canceled = false AND s.ca = 'CA'"
            + "   AND s.sale_date BETWEEN :startDate AND :endDate AND sl.sale_date >= :startDate"
            + " GROUP BY u.id, u.first_name, u.last_name, u.login"
            + " ORDER BY montant_total DESC";

    private static final String GENERICS_SUBSTITUTION_SQL =
            "SELECT" + "  COUNT(DISTINCT sl.produit_id) AS total_produits,"
                    + "  COUNT(DISTINCT CASE WHEN sub_g.id IS NOT NULL THEN sl.produit_id END) AS produits_generiques,"
                    + "  COUNT(DISTINCT CASE WHEN sub_p.id IS NOT NULL THEN sl.produit_id END) AS princeps_avec_generique,"
                    + "  COALESCE(SUM(sl.sales_amount), 0) AS ca_total,"
                    + "  COALESCE(SUM(CASE WHEN sub_g.id IS NOT NULL THEN sl.sales_amount ELSE 0 END), 0) AS ca_generiques,"
                    + "  COALESCE(SUM(CASE WHEN sub_p.id IS NOT NULL THEN sl.sales_amount ELSE 0 END), 0) AS ca_princeps"
                    + " FROM sales s"
                    + " JOIN sales_line sl ON sl.sales_id = s.id AND sl.sales_sale_date = s.sale_date"
                    + " LEFT JOIN substitut sub_g ON sub_g.substitut_id = sl.produit_id AND sub_g.type_substitut = 'GENERIQUE'"
                    + " LEFT JOIN substitut sub_p ON sub_p.produit_id = sl.produit_id AND sub_p.type_substitut = 'GENERIQUE'"
                    + " WHERE s.statut = 'CLOSED' AND s.canceled = false AND s.ca = 'CA'"
                    + "   AND s.sale_date BETWEEN :startDate AND :endDate AND sl.sale_date >= :startDate";

    private final EntityManager entityManager;

    public DashboardCARepository(EntityManager entityManager) {
        this.entityManager = entityManager;
    }

    /**
     * CA net et nombre de ventes d'une journée, par heure de création de la vente : la même assiette
     * que {@code mv_dashboard_ca_daily} (ventes clôturées, non annulées, au CA), lue directement dans
     * {@code sales} — la vue n'a pas l'heure. L'heure est celle de {@code created_at}, comme la borne
     * horaire de {@code sales_summary_json} (V2.1.84).
     */
    @SuppressWarnings("unchecked")
    public List<Object[]> findCaParHeure(LocalDate jour) {
        return entityManager
                .createNativeQuery(CA_PAR_HEURE_SQL)
                .setParameter("jour", jour)
                .getResultList();
    }

    @SuppressWarnings("unchecked")
    public List<Object[]> findDailySummary(LocalDate startDate, LocalDate endDate) {
        return entityManager
                .createNativeQuery(DAILY_SUMMARY_SQL)
                .setParameter("startDate", startDate)
                .setParameter("endDate", endDate)
                .getResultList();
    }

    public Object[] getPeriodAggregation(LocalDate startDate, LocalDate endDate) {
        return (Object[]) entityManager
                .createNativeQuery(PERIOD_AGGREGATION_SQL)
                .setParameter("startDate", startDate)
                .setParameter("endDate", endDate)
                .getSingleResult();
    }

    @SuppressWarnings("unchecked")
    public List<Object[]> findPaymentMethodDistribution(LocalDate startDate, LocalDate endDate) {
        return entityManager
                .createNativeQuery(PAYMENT_METHODS_SQL)
                .setParameter("startDate", startDate)
                .setParameter("endDate", endDate)
                .getResultList();
    }

    @SuppressWarnings("unchecked")
    public List<Object[]> findProductFamilyDistribution(LocalDate startDate, LocalDate endDate) {
        return entityManager
                .createNativeQuery(PRODUCT_FAMILIES_SQL)
                .setParameter("startDate", startDate)
                .setParameter("endDate", endDate)
                .getResultList();
    }

    @SuppressWarnings("unchecked")
    public List<Object[]> findTopProducts(LocalDate startDate, LocalDate endDate, int limit) {
        return entityManager
                .createNativeQuery(TOP_PRODUCTS_SQL)
                .setParameter("period", startDate)
                .setParameter("startDate", startDate)
                .setParameter("endDate", endDate)
                .setMaxResults(limit)
                .getResultList();
    }

    @SuppressWarnings("unchecked")
    public List<Object[]> findBasketEvolutionMonthly() {
        return entityManager.createNativeQuery(BASKET_EVOLUTION_SQL).getResultList();
    }

    public long getDetteFournisseur() {
        Number result =
                (Number) entityManager.createNativeQuery(DETTE_FOURNISSEUR_SQL).getSingleResult();
        return result != null ? result.longValue() : 0L;
    }

    public long getCreanceTiersPayant() {
        Number result = (Number) entityManager.createNativeQuery(CREANCE_TP_SQL).getSingleResult();
        return result != null ? result.longValue() : 0L;
    }

    public long getNbEcheancesEnRetard() {
        Number result = (Number)
                entityManager.createNativeQuery(NB_ECHEANCES_RETARD_SQL).getSingleResult();
        return result != null ? result.longValue() : 0L;
    }

    public long getNbFacturesImpayees() {
        Number result = (Number)
                entityManager.createNativeQuery(NB_FACTURES_IMPAYEES_SQL).getSingleResult();
        return result != null ? result.longValue() : 0L;
    }

    @Transactional
    public void refreshViews() {
        entityManager.createNativeQuery("SELECT refresh_dashboard_ca_views()").getSingleResult();
    }

    public Object[] findRemisesKpi(LocalDate startDate, LocalDate endDate) {
        return (Object[]) entityManager
                .createNativeQuery(REMISES_KPI_SQL)
                .setParameter("startDate", startDate)
                .setParameter("endDate", endDate)
                .getSingleResult();
    }

    @SuppressWarnings("unchecked")
    public List<Object[]> findRemisesTopProducts(LocalDate startDate, LocalDate endDate, int limit) {
        return entityManager
                .createNativeQuery(REMISES_TOP_PRODUCTS_SQL)
                .setParameter("startDate", startDate)
                .setParameter("endDate", endDate)
                .setMaxResults(limit)
                .getResultList();
    }

    @SuppressWarnings("unchecked")
    public List<Object[]> findSalesByStaff(LocalDate startDate, LocalDate endDate) {
        return entityManager
                .createNativeQuery(SALES_BY_STAFF_SQL)
                .setParameter("startDate", startDate)
                .setParameter("endDate", endDate)
                .getResultList();
    }

    public Object[] findGenericsSubstitutionStats(LocalDate startDate, LocalDate endDate) {
        return (Object[]) entityManager
                .createNativeQuery(GENERICS_SUBSTITUTION_SQL)
                .setParameter("startDate", startDate)
                .setParameter("endDate", endDate)
                .getSingleResult();
    }
}
