package com.kobe.warehouse.service.sale.integration;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.kobe.warehouse.domain.CashSale;
import com.kobe.warehouse.domain.Produit;
import com.kobe.warehouse.domain.SaleId;
import com.kobe.warehouse.domain.SaleLineId;
import com.kobe.warehouse.domain.SalesLine;
import com.kobe.warehouse.domain.StockProduit;
import com.kobe.warehouse.domain.UninsuredCustomer;
import com.kobe.warehouse.domain.enumeration.CategorieChiffreAffaire;
import com.kobe.warehouse.domain.enumeration.NatureVente;
import com.kobe.warehouse.domain.enumeration.SalesStatut;
import com.kobe.warehouse.domain.enumeration.TypePrescription;
import com.kobe.warehouse.repository.CashRegisterRepository;
import com.kobe.warehouse.service.dto.CashSaleDTO;
import com.kobe.warehouse.service.dto.PaymentDTO;
import com.kobe.warehouse.service.dto.PaymentModeDTO;
import com.kobe.warehouse.service.dto.SaleLineDTO;
import com.kobe.warehouse.service.dto.records.UpdateSaleInfo;
import com.kobe.warehouse.service.errors.PaymentAmountException;
import com.kobe.warehouse.test.IntegrationPostgresDatabase;
import jakarta.persistence.OptimisticLockException;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.hibernate.StaleStateException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.orm.ObjectOptimisticLockingFailureException;

/**
 * {@link com.kobe.warehouse.service.sale.SaleService} sur un vrai PostgreSQL.
 *
 * <p>Le service ne calcule presque rien seul : il compose des écritures sur des tables partitionnées
 * par date, avec un identifiant composite {@code (id, sale_date)}, une contrainte d'unicité sur
 * {@code (produit_id, sales_id, sale_date)} et un stock modifié en marge de la vente. Un double
 * mémoire des repositories accepterait tout cela sans broncher ; Postgres, non.
 */
@DisplayName("SaleService — vente comptant sur PostgreSQL")
class SaleServiceIntegrationTest extends AbstractSaleIntegrationTest {

    @Test
    @DisplayName("La vente créée et sa ligne sont écrites en base, montants calculés")
    void creationVenteComptant() {
        Produit produit = produitEnStock("DOLIPRANE 1000", 1_000, 600, 0, 50);

        CashSaleDTO cree = services.saleService.createCashSale(venteDe(produit, 2));
        viderLeCache();

        CashSale vente = em.find(CashSale.class, cree.getSaleId());
        assertNotNull(vente, "la vente est bien en base, pas seulement en mémoire");
        assertEquals(2_000, vente.getSalesAmount());
        assertEquals(2_000, vente.getNetAmount());
        assertEquals(1_200, vente.getCostAmount(), "2 × 600 de prix d'achat");
        assertEquals(SalesStatut.ACTIVE, vente.getStatut());
        assertEquals(1, vente.getSalesLines().size());
        assertEquals(
                1,
                compter("SELECT count(*) FROM sales_line WHERE sales_id = "
                        + cree.getSaleId().getId()),
                "la ligne est rattachée à la vente par le couple (sales_id, sales_sale_date)");
    }

    @Test
    @DisplayName("Le stock n'est débité qu'à la clôture, pas à la saisie de la ligne")
    void leStockNestDebiteQuALaCloture() {
        Produit produit = produitEnStock("EFFERALGAN", 500, 300, 0, 20);

        CashSaleDTO cree = services.saleService.createCashSale(venteDe(produit, 3));
        viderLeCache();
        assertEquals(20, stockRayon(produit), "la saisie ne touche pas encore au stock");

        cloturer(cree.getSaleId(), 1_500);
        viderLeCache();

        assertEquals(17, stockRayon(produit), "le débit a lieu au moment de la clôture");
    }

    @Test
    @DisplayName("Ajouter deux fois le même produit met à jour la ligne au lieu de la dupliquer")
    void memeProduitDeuxFois() {
        Produit produit = produitEnStock("AMOXICILLINE", 800, 500, 0, 40);

        CashSaleDTO cree = services.saleService.createCashSale(venteDe(produit, 1));
        SaleLineDTO ajout = ligneDe(produit, 2);
        ajout.setSaleCompositeId(cree.getSaleId());
        services.saleService.addOrUpdateSaleLine(ajout);
        viderLeCache();

        assertEquals(
                1,
                compter("SELECT count(*) FROM sales_line WHERE sales_id = "
                        + cree.getSaleId().getId()),
                "la contrainte d'unicité (produit_id, sales_id, sale_date) interdit le doublon");
        CashSale vente = em.find(CashSale.class, cree.getSaleId());
        assertEquals(3, vente.getSalesLines().iterator().next().getQuantityRequested());
        assertEquals(2_400, vente.getSalesAmount(), "3 × 800, recalculé depuis les lignes");
    }

    @Test
    @DisplayName("Un second produit s'ajoute et la vente totalise les deux lignes")
    void deuxProduitsDifferents() {
        Produit premier = produitEnStock("VITAMINE C", 1_000, 600, 0, 30);
        Produit second = produitEnStock("SIROP TOUX", 2_500, 1_500, 18, 30);

        CashSaleDTO cree = services.saleService.createCashSale(venteDe(premier, 2));
        SaleLineDTO ajout = ligneDe(second, 1);
        ajout.setSaleCompositeId(cree.getSaleId());
        services.saleService.addOrUpdateSaleLine(ajout);
        viderLeCache();

        CashSale vente = em.find(CashSale.class, cree.getSaleId());
        assertEquals(2, vente.getSalesLines().size());
        assertEquals(4_500, vente.getSalesAmount());
        // 2 000 exonérés + 2 500 à 18 % : seul le second porte de la TVA.
        assertEquals(381, vente.getTaxAmount(), "2 500 − ceil(2 500 / 1,18) = 2 500 − 2 119");
    }

    @Test
    @DisplayName("La clôture ferme la vente, lui donne sa référence et enregistre le règlement")
    void clotureDeLaVente() {
        Produit produit = produitEnStock("SPASFON", 1_500, 900, 0, 10);
        CashSaleDTO cree = services.saleService.createCashSale(venteDe(produit, 2));

        services.saleService.save(clotureDe(cree.getSaleId(), 3_000));
        viderLeCache();

        CashSale vente = em.find(CashSale.class, cree.getSaleId());
        assertEquals(SalesStatut.CLOSED, vente.getStatut());
        assertNotNull(vente.getNumberTransaction());
        assertEquals(0, vente.getRestToPay());
        assertEquals(
                1,
                compter("SELECT count(*) FROM payment_transaction WHERE sale_id = "
                        + cree.getSaleId().getId()),
                "le règlement espèces est écrit dans la table partitionnée des transactions");
    }

    @Test
    @DisplayName("Une vente non différée réglée en deçà du dû est refusée")
    void reglementInsuffisant() {
        Produit produit = produitEnStock("ASPIRINE", 1_000, 600, 0, 10);
        CashSaleDTO cree = services.saleService.createCashSale(venteDe(produit, 2));

        CashSaleDTO cloture = clotureDe(cree.getSaleId(), 2_000);
        cloture.setPayrollAmount(500);

        assertThrows(PaymentAmountException.class, () -> services.saleService.save(cloture));
    }

    /**
     * L'annulation est réversible par construction : elle n'efface rien, elle écrit une vente
     * miroir aux montants négatifs qui neutralise la première, et rend le stock. La contrainte
     * {@code sales_line_declarable_ck} refusait ces lignes négatives jusqu'à la migration V1.9.3 ;
     * ce test la garde honnête.
     */
    @Test
    @DisplayName("L'annulation écrit une contrepassation négative et rend le stock")
    void annulationDUneVente() {
        Produit produit = produitEnStock("IBUPROFENE", 1_000, 700, 0, 25);
        CashSaleDTO cree = services.saleService.createCashSale(venteDe(produit, 4));
        cloturer(cree.getSaleId(), 4_000);
        viderLeCache();
        assertEquals(21, stockRayon(produit));

        services.saleService.cancelCashSale(cree.getSaleId(), "erreur de saisie");
        viderLeCache();

        CashSale originale = em.find(CashSale.class, cree.getSaleId());
        assertTrue(originale.isCanceled());
        assertEquals("erreur de saisie", originale.getCancelComment());
        assertEquals(
                1,
                compter("SELECT count(*) FROM sales WHERE canceled_sale_id = "
                        + cree.getSaleId().getId()),
                "la copie pointe vers la vente qu'elle annule");
        assertEquals(
                -4_000,
                compter("SELECT sales_amount FROM sales WHERE canceled_sale_id = "
                        + cree.getSaleId().getId()),
                "la contrepassation porte le montant en négatif");
        assertEquals(
                -4_000,
                compter("SELECT amount_to_be_taken_into_account FROM sales_line"
                        + " WHERE sales_id = (SELECT id FROM sales WHERE canceled_sale_id = "
                        + cree.getSaleId().getId() + ")"),
                "le montant déclarable est négatif lui aussi : c'est ce qui annule le chiffre d'affaires");
        assertEquals(25, stockRayon(produit), "le stock revient à son niveau d'avant la vente");
    }

    @Test
    @DisplayName("Supprimer une ligne retire son montant de la vente et la ligne de la base")
    void suppressionDeLigne() {
        Produit premier = produitEnStock("PARACETAMOL", 1_000, 600, 0, 30);
        Produit second = produitEnStock("MAGNESIUM", 2_000, 1_200, 0, 30);
        CashSaleDTO cree = services.saleService.createCashSale(venteDe(premier, 1));
        SaleLineDTO ajout = ligneDe(second, 1);
        ajout.setSaleCompositeId(cree.getSaleId());
        SaleLineDTO ligneAjoutee = services.saleService.addOrUpdateSaleLine(ajout);

        services.saleService.deleteSaleLineById(
                new SaleLineId(ligneAjoutee.getId(), cree.getSaleId().getSaleDate()));
        viderLeCache();

        assertEquals(
                1,
                compter("SELECT count(*) FROM sales_line WHERE sales_id = "
                        + cree.getSaleId().getId()));
        assertEquals(1_000, em.find(CashSale.class, cree.getSaleId()).getSalesAmount());
    }

    @Test
    @DisplayName("Mettre en attente une vente sans ligne la supprime de la base")
    void miseEnAttenteDUneVenteVide() {
        Produit produit = produitEnStock("COMPRESSES", 300, 150, 0, 10);
        CashSaleDTO cree = services.saleService.createCashSale(venteDe(produit, 1));
        // Comme en production, la suppression arrive dans une requête distincte : la ligne est
        // déjà en base quand on la retire.
        viderLeCache();
        SalesLine ligne = em.find(CashSale.class, cree.getSaleId())
                .getSalesLines()
                .iterator()
                .next();
        services.saleService.deleteSaleLineById(ligne.getId());

        CashSaleDTO attente = new CashSaleDTO();
        attente.setSaleId(cree.getSaleId());
        services.saleService.putCashSaleOnHold(attente);
        viderLeCache();

        assertEquals(
                0,
                compter("SELECT count(*) FROM sales WHERE id = "
                        + cree.getSaleId().getId()));
    }

    @Test
    @DisplayName("Le client rattaché à la vente est relu depuis la base")
    void rattachementDuClient() {
        Produit produit = produitEnStock("PANSEMENTS", 400, 200, 0, 10);
        CashSaleDTO cree = services.saleService.createCashSale(venteDe(produit, 1));
        UninsuredCustomer client = client("KOUASSI", "Ama", "CLI-INT-1");

        services.saleService.setCustomer(new UpdateSaleInfo(cree.getSaleId(), client.getId()));
        viderLeCache();

        assertEquals(
                client.getId(),
                em.find(CashSale.class, cree.getSaleId()).getCustomer().getId());

        services.saleService.removeCustomer(cree.getSaleId());
        viderLeCache();
        assertNull(em.find(CashSale.class, cree.getSaleId()).getCustomer());
    }

    @Test
    @DisplayName("Chaque écriture de la vente fait avancer sa version")
    void laVersionAvanceAChaqueEcriture() {
        Produit produit = produitEnStock("VOGALENE", 900, 500, 0, 10);
        CashSaleDTO cree = services.saleService.createCashSale(venteDe(produit, 1));
        viderLeCache();
        long avant = version(cree.getSaleId());

        cloturer(cree.getSaleId(), 900);
        viderLeCache();

        assertTrue(version(cree.getSaleId()) > avant, "la clôture a incrémenté la version");
    }

    /**
     * Le double encaissement : le poste A a chargé la vente, le poste B l'a écrite entre-temps. A
     * doit échouer, et non écraser silencieusement ce que B a enregistré.
     */
    @Test
    @DisplayName("Une écriture partie d'une vente périmée échoue au lieu d'écraser l'autre")
    void ecriturePerimeeRefusee() {
        Produit produit = produitEnStock("SMECTA", 1_200, 700, 0, 10);
        CashSaleDTO cree = services.saleService.createCashSale(venteDe(produit, 2));
        viderLeCache();
        CashSale chargeeParA = em.find(CashSale.class, cree.getSaleId());
        assertNotNull(chargeeParA);

        em.createNativeQuery("UPDATE sales SET version = version + 1 WHERE id = :id AND sale_date = :date")
                .setParameter("id", cree.getSaleId().getId())
                .setParameter("date", cree.getSaleId().getSaleDate())
                .executeUpdate();

        RuntimeException erreur = assertThrows(RuntimeException.class, () -> {
            cloturer(cree.getSaleId(), 2_400);
            em.flush();
        });
        assertTrue(estUnConflitDeVersion(erreur), () -> "conflit de version attendu, obtenu : " + erreur);
    }

    /**
     * Le poste garde la réponse de création comme vente courante, sans la relire : si elle portait
     * une version antérieure à celle écrite, l'encaissement suivant partirait en faux conflit.
     */
    @Test
    @DisplayName("La vente renvoyée à la création porte la version réellement écrite")
    void laCreationRenvoieLaVersionEcrite() {
        Produit produit = produitEnStock("MAALOX", 1_100, 600, 0, 10);
        CashSaleDTO cree = services.saleService.createCashSale(venteDe(produit, 1));
        viderLeCache();

        assertEquals(version(cree.getSaleId()), cree.getVersion());
    }

    @Test
    @DisplayName("Un encaissement portant la version affichée passe")
    void encaissementAvecLaVersionAffichee() {
        Produit produit = produitEnStock("GAVISCON", 1_300, 800, 0, 10);
        CashSaleDTO cree = services.saleService.createCashSale(venteDe(produit, 1));
        viderLeCache();

        CashSaleDTO cloture = clotureDe(cree.getSaleId(), 1_300);
        cloture.setVersion(cree.getVersion());
        services.saleService.save(cloture);
        viderLeCache();

        assertEquals(
                SalesStatut.CLOSED, em.find(CashSale.class, cree.getSaleId()).getStatut());
    }

    // ===== outils =====

    private long version(SaleId saleId) {
        return compter("SELECT version FROM sales WHERE id = " + saleId.getId() + " AND sale_date = '"
                + saleId.getSaleDate() + "'");
    }

    private static boolean estUnConflitDeVersion(Throwable erreur) {
        for (Throwable t = erreur; t != null; t = t.getCause() == t ? null : t.getCause()) {
            if (t instanceof OptimisticLockException
                    || t instanceof ObjectOptimisticLockingFailureException
                    || t instanceof StaleStateException) {
                return true;
            }
        }
        return false;
    }

    private int stockRayon(Produit produit) {
        StockProduit stock =
                services.stockProduitRepository.findOneByProduitIdAndStockageId(produit.getId(), STORAGE_RAYON_ID);
        return stock.getQtyStock() + stock.getQtyUG();
    }

    private void cloturer(SaleId saleId, int montant) {
        services.saleService.save(clotureDe(saleId, montant));
    }

    @Test
    @DisplayName("La clôture de caisse totalise les règlements des ventes clôturées de la caisse, et d'elles seules")
    void clotureDeCaisseVentesParMode() {
        Produit produit = produitEnStock("DOLIPRANE CAISSE", 1_000, 600, 0, 20);
        CashSaleDTO premiere = services.saleService.createCashSale(venteDe(produit, 2));
        services.saleService.save(clotureEnEspeces(premiere.getSaleId(), 2_000));
        CashSaleDTO seconde = services.saleService.createCashSale(venteDe(produit, 3));
        services.saleService.save(clotureEnEspeces(seconde.getSaleId(), 3_000));
        // Une vente encore en cours n'a ni statut CLOSED ni règlement : elle ne compte pas.
        services.saleService.createCashSale(venteDe(produit, 1));
        viderLeCache();

        var parMode = IntegrationPostgresDatabase.bean(CashRegisterRepository.class)
                .findCashRegisterSalesDataById(
                        caisse.getId(), Set.of(CategorieChiffreAffaire.CA.name()), Set.of(SalesStatut.CLOSED.name()));

        assertEquals(1, parMode.size(), "un seul mode (espèces) et un seul type de transaction");
        assertEquals("CASH", parMode.getFirst().getPaymentModeCode());
        assertEquals(5_000, parMode.getFirst().getPaidAmount().intValue());
        // La requête d'origine, qui partait des ventes de la caisse : la réécriture doit lui donner raison.
        Object[] origine = (Object[])
                em.createNativeQuery("""
                        SELECT SUM(p.paid_amount), SUM(p.reel_amount) FROM sales s
                        JOIN payment_transaction p ON s.id = p.sale_id
                        WHERE s.ca = 'CA' AND s.cash_register_id = :caisse AND s.statut = 'CLOSED'""").setParameter("caisse", caisse.getId()).getSingleResult();
        assertEquals(
                ((Number) origine[0]).intValue(),
                parMode.getFirst().getPaidAmount().intValue());
        assertEquals(
                ((Number) origine[1]).intValue(),
                parMode.getFirst().getReelAmount().intValue());
        assertEquals(
                0,
                IntegrationPostgresDatabase.bean(CashRegisterRepository.class)
                        .findCashRegisterSalesDataById(
                                caisse.getId(),
                                Set.of(CategorieChiffreAffaire.CA.name()),
                                Set.of(SalesStatut.CANCELED.name()))
                        .size(),
                "aucune vente annulée sur la caisse");
    }

    /**
     * La couverture de stock d'une page du catalogue (couverture_stock_produits, V2.1.73) applique aux seuls
     * produits demandés la formule de la vue v_stock_rotation des rapports : les deux doivent donner le même
     * nombre de jours.
     */
    @Test
    void couvertureDeStockIdentiqueALaVue() {
        Produit vendu = produitEnStock("COUVERTURE VENDU", 1_000, 600, 0, 40);
        Produit invendu = produitEnStock("COUVERTURE INVENDU", 1_000, 600, 0, 40);
        em.createNativeQuery("UPDATE produit SET type_produit = 'PACKAGE' WHERE id IN (:ids)")
                .setParameter("ids", List.of(vendu.getId(), invendu.getId()))
                .executeUpdate();
        CashSaleDTO premiere = services.saleService.createCashSale(venteDe(vendu, 2));
        services.saleService.save(clotureEnEspeces(premiere.getSaleId(), 2_000));
        CashSaleDTO seconde = services.saleService.createCashSale(venteDe(vendu, 3));
        services.saleService.save(clotureEnEspeces(seconde.getSaleId(), 3_000));
        viderLeCache();

        List<Integer> ids = List.of(vendu.getId(), invendu.getId());
        Map<Integer, Object> vue = new HashMap<>();
        for (Object[] ligne : (List<Object[]>) em.createNativeQuery(
                        "SELECT produit_id, couverture_stock_jours FROM v_stock_rotation WHERE produit_id IN (:ids)")
                .setParameter("ids", ids)
                .getResultList()) {
            vue.put(((Number) ligne[0]).intValue(), ligne[1]);
        }
        Map<Integer, Object> fonction = new HashMap<>();
        for (Object[] ligne : (List<Object[]>) em.createNativeQuery(
                        "SELECT produit_id, couverture_stock_jours FROM couverture_stock_produits(ARRAY(SELECT p.id FROM produit p WHERE p.id IN (:ids)))")
                .setParameter("ids", ids)
                .getResultList()) {
            fonction.put(((Number) ligne[0]).intValue(), ligne[1]);
        }

        assertEquals(2, vue.size(), "les deux produits figurent dans la vue");
        assertNotNull(vue.get(vendu.getId()), "un produit vendu en stock a une couverture");
        assertNull(vue.get(invendu.getId()), "un produit jamais vendu n'en a pas");
        assertEquals(vue.keySet(), fonction.keySet());
        assertEquals(((Number) vue.get(vendu.getId())).intValue(), ((Number) fonction.get(vendu.getId())).intValue());
        assertNull(fonction.get(invendu.getId()));
    }

    /** Une clôture réglée en espèces : le montant retenu d'un règlement espèces est le montant versé. */
    private CashSaleDTO clotureEnEspeces(SaleId saleId, int montant) {
        CashSaleDTO dto = clotureDe(saleId, montant);
        dto.getPayments().forEach(p -> p.setMontantVerse(montant));
        return dto;
    }

    private CashSaleDTO clotureDe(SaleId saleId, int montant) {
        CashSaleDTO dto = new CashSaleDTO();
        dto.setSaleId(saleId);
        dto.setPayrollAmount(montant);
        dto.setAmountToBePaid(montant);
        dto.setRestToPay(0);
        dto.setMontantRendu(0);
        PaymentDTO reglement = new PaymentDTO();
        reglement.setPaidAmount(montant);
        reglement.setNetAmount(montant);
        reglement.setPaymentMode(new PaymentModeDTO().setCode("CASH"));
        dto.setPayments(List.of(reglement));
        return dto;
    }

    private CashSaleDTO venteDe(Produit produit, int quantite) {
        CashSaleDTO dto = new CashSaleDTO();
        dto.setNatureVente(NatureVente.COMPTANT);
        dto.setTypePrescription(TypePrescription.PRESCRIPTION);
        dto.setSalesLines(List.of(ligneDe(produit, quantite)));
        return dto;
    }

    private SaleLineDTO ligneDe(Produit produit, int quantite) {
        SaleLineDTO ligne = new SaleLineDTO();
        ligne.setProduitId(produit.getId());
        ligne.setQuantityRequested(quantite);
        ligne.setQuantitySold(quantite);
        ligne.setRegularUnitPrice(produit.getRegularUnitPrice());
        return ligne;
    }
}
