package com.kobe.warehouse.service.dashboard.integration;

import static org.assertj.core.api.Assertions.assertThat;

import com.kobe.warehouse.domain.Fournisseur;
import com.kobe.warehouse.domain.Produit;
import com.kobe.warehouse.domain.enumeration.OrderStatut;
import com.kobe.warehouse.service.dto.dashboard.CommandesEnCoursDTO;
import com.kobe.warehouse.service.dto.dashboard.PeremptionsDTO;
import com.kobe.warehouse.service.dto.dashboard.RotationStockDTO;
import com.kobe.warehouse.service.dto.dashboard.SuggestionReapproDTO;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

/**
 * Le tableau de bord du responsable des commandes écrit son SQL à la main, directement sur
 * l'{@link jakarta.persistence.EntityManager} : quatre tuiles, une douzaine de requêtes natives qui
 * nomment des colonnes, comparent des dates et divisent des quantités. Hibernate ne les regarde
 * pas ; seul PostgreSQL peut dire si elles tiennent.
 *
 * <p>Ce qui s'y joue n'est pas de l'affichage. Les <b>tranches de péremption</b> décident de ce
 * qu'on retourne au grossiste avant qu'il ne soit trop tard, et une borne mal placée fait passer un
 * produit d'« à surveiller » à « perdu ». La <b>rotation</b> est annuelle, lue dans {@code v_stock_rotation}
 * comme le rapport de rotation : douze mois de ventes clôturées face au stock du produit. Les
 * <b>suggestions de réapprovisionnement</b> lisent SEMOIS, la configuration calculée du produit
 * et son stock de l'officine, comme l'écran Commande.
 *
 * <p>Les trois tuiles déléguées aux services de rapport — alertes, ABC, performance fournisseur —
 * sont couvertes sans base par {@code ResponsableCommandeDashboardServiceImplTest} : leurs sources
 * sont des vues matérialisées rafraîchies par des jobs, hors du périmètre de ce paquet.
 */
@DisplayName("ResponsableCommandeDashboardService — SQL natif sur une vraie base")
class ResponsableCommandeDashboardServiceIntegrationTest extends AbstractDashboardIntegrationTest {

    // ===== commandes en cours =====

    @Nested
    @DisplayName("Commandes en cours")
    class CommandesEnCours {

        @Test
        @DisplayName("compte les commandes passées et celles en cours de réception, et totalise leur coût")
        void compteEtTotalise() {
            Fournisseur laborex = fournisseur("LABOREX " + unique(""));
            commande(laborex, OrderStatut.REQUESTED, 1);
            commande(laborex, OrderStatut.REQUESTED, 1);
            commande(laborex, OrderStatut.RECEIVED, 1);
            viderLeCache();

            CommandesEnCoursDTO resultat = services.responsableCommandeDashboardService.getCommandesEnCours();

            assertThat(resultat.enAttente()).isEqualTo(2);
            assertThat(resultat.aReceptionner()).isEqualTo(1);
            // Au coût (gross_amount, 100 000 chacune), pas au prix de vente (order_amount, 150 000).
            assertThat(resultat.totalMontant()).isEqualTo(300_000L);
        }

        /** Une commande clôturée est livrée et soldée : elle n'est plus « en cours ». */
        @Test
        @DisplayName("une commande clôturée ne compte plus")
        void commandeClotureeExclue() {
            commande(fournisseur("A " + unique("")), OrderStatut.CLOSED, 1);
            viderLeCache();

            CommandesEnCoursDTO resultat = services.responsableCommandeDashboardService.getCommandesEnCours();

            assertThat(resultat.enAttente()).isZero();
            assertThat(resultat.aReceptionner()).isZero();
            assertThat(resultat.totalMontant()).isZero();
        }

        @Test
        @DisplayName("base vierge : tout à zéro")
        void baseVierge() {
            CommandesEnCoursDTO resultat = services.responsableCommandeDashboardService.getCommandesEnCours();

            assertThat(resultat.enAttente()).isZero();
            assertThat(resultat.aReceptionner()).isZero();
            assertThat(resultat.totalMontant()).isZero();
        }
    }

    // ===== péremptions =====

    @Nested
    @DisplayName("Péremptions")
    class Peremptions {

        /**
         * Les trois tranches sont ce qui déclenche une action différente : négocier un retour,
         * pousser le produit en avant, ou simplement surveiller. Un lot rangé dans la mauvaise
         * tranche fait perdre le délai de négociation avec le grossiste.
         */
        @Test
        @DisplayName("range chaque lot dans sa tranche d'échéance")
        void rangeParTranche() {
            Produit produit = produit(unique("DOLIPRANE"), 5);
            lot(produit, LocalDate.now().plusDays(20), 10);
            lot(produit, LocalDate.now().plusMonths(2), 10);
            lot(produit, LocalDate.now().plusMonths(4), 10);
            viderLeCache();

            PeremptionsDTO resultat = services.responsableCommandeDashboardService.getPeremptions();

            assertThat(resultat.unMois()).isEqualTo(1);
            assertThat(resultat.unATroisMois()).isEqualTo(1);
            assertThat(resultat.troisASixMois()).isEqualTo(1);
        }

        /** Les tranches comptent des <b>produits</b>, pas des lots : deux lots proches n'en font qu'un. */
        @Test
        @DisplayName("un produit à deux lots dans la même tranche n'est compté qu'une fois")
        void comptageParProduit() {
            Produit produit = produit(unique("DOLIPRANE"), 5);
            lot(produit, LocalDate.now().plusDays(10), 10);
            lot(produit, LocalDate.now().plusDays(20), 10);
            viderLeCache();

            assertThat(services.responsableCommandeDashboardService
                            .getPeremptions()
                            .unMois())
                    .isEqualTo(1);
        }

        @Test
        @DisplayName("un lot au-delà de six mois est hors de portée de l'écran")
        void auDelaDeSixMoisIgnore() {
            Produit produit = produit(unique("DOLIPRANE"), 5);
            lot(produit, LocalDate.now().plusMonths(9), 10);
            viderLeCache();

            PeremptionsDTO resultat = services.responsableCommandeDashboardService.getPeremptions();

            assertThat(resultat.unMois()).isZero();
            assertThat(resultat.unATroisMois()).isZero();
            assertThat(resultat.troisASixMois()).isZero();
            assertThat(resultat.valeurTotale()).isZero();
        }

        @Test
        @DisplayName("un lot épuisé ne vaut plus rien et ne périme plus")
        void lotEpuiseIgnore() {
            Produit produit = produit(unique("DOLIPRANE"), 5);
            lot(produit, LocalDate.now().plusDays(10), 0);
            viderLeCache();

            PeremptionsDTO resultat = services.responsableCommandeDashboardService.getPeremptions();

            assertThat(resultat.unMois()).isZero();
            assertThat(resultat.valeurTotale()).isZero();
        }

        /**
         * Au prix d'achat HT du lot, comme le bandeau : c'est ce que l'officine perd. Le prix de vente TTC y ajoutait
         * la marge et la TVA, qu'elle ne perd pas.
         */
        @Test
        @DisplayName("la valeur est celle du stock menacé, au prix d'achat HT, répartie par tranche")
        void valeurDuStockMenace() {
            Produit produit = produit(unique("DOLIPRANE"), 5); // prix d'achat du lot : 6 000
            lot(produit, LocalDate.now().plusDays(20), 3);
            lot(produit, LocalDate.now().plusMonths(4), 2);
            viderLeCache();

            PeremptionsDTO resultat = services.responsableCommandeDashboardService.getPeremptions();

            assertThat(resultat.valeurTotale()).isEqualTo(30_000L);
            assertThat(resultat.valeurUnMois()).isEqualTo(18_000L);
            assertThat(resultat.valeurUnATroisMois()).isZero();
            assertThat(resultat.valeurTroisASixMois()).isEqualTo(12_000L);
        }

        @Test
        @DisplayName("un lot déjà périmé et encore en stock est compté à part, hors des six mois à venir")
        void perimesEncoreEnStock() {
            Produit produit = produit(unique("DOLIPRANE"), 5);
            lot(produit, LocalDate.now().minusDays(5), 2);
            viderLeCache();

            PeremptionsDTO resultat = services.responsableCommandeDashboardService.getPeremptions();

            assertThat(resultat.perimes()).isEqualTo(1);
            assertThat(resultat.valeurPerimes()).isEqualTo(12_000L);
            assertThat(resultat.unMois()).isZero();
            assertThat(resultat.valeurTotale()).isZero();
        }

        @Test
        @DisplayName("base vierge : aucune péremption")
        void baseVierge() {
            PeremptionsDTO resultat = services.responsableCommandeDashboardService.getPeremptions();

            assertThat(resultat.unMois()).isZero();
            assertThat(resultat.valeurTotale()).isZero();
        }
    }

    // ===== rotation du stock =====

    @Nested
    @DisplayName("Rotation du stock")
    class Rotation {

        /**
         * Rotation annuelle = quantité vendue sur douze mois ÷ stock : quatre fois et plus, le produit
         * est rapide ; de deux à quatre, normal ; en dessous, lent.
         */
        @Test
        @DisplayName("sépare les produits rapides, normaux et lents selon leurs ventes sur douze mois")
        void classeLesProduits() {
            venduRecemment(produitEnStock(1), 5); // 5 / 1 → rapide
            venduRecemment(produitEnStock(1), 3); // 3 / 1 → normal
            venduRecemment(produitEnStock(1), 1); // 1 / 1 → lent
            viderLeCache();

            RotationStockDTO resultat = services.responsableCommandeDashboardService.getRotationStock();

            assertThat(resultat.rapide()).isEqualTo(1);
            assertThat(resultat.normal()).isEqualTo(1);
            assertThat(resultat.lent()).isEqualTo(1);
        }

        @Test
        @DisplayName("un produit jamais vendu est un produit lent")
        void produitJamaisVenduEstLent() {
            produitEnStock(10);
            viderLeCache();

            RotationStockDTO resultat = services.responsableCommandeDashboardService.getRotationStock();

            assertThat(resultat.lent()).isEqualTo(1);
            assertThat(resultat.rapide()).isZero();
        }

        /** Un produit en rupture n'a pas de rotation : diviser par zéro n'a rien à afficher. */
        @Test
        @DisplayName("un produit sans stock est hors du classement")
        void produitSansStockExclu() {
            produitEnStock(0);
            viderLeCache();

            RotationStockDTO resultat = services.responsableCommandeDashboardService.getRotationStock();

            assertThat(resultat.rapide() + resultat.normal() + resultat.lent()).isZero();
        }

        @Test
        @DisplayName("une vente de plus d'un an ne compte plus dans la rotation")
        void venteHorsFenetreIgnoree() {
            Produit produit = produitEnStock(1);
            venduLe(produit, 10, LocalDate.now().minusMonths(13));
            viderLeCache();

            RotationStockDTO resultat = services.responsableCommandeDashboardService.getRotationStock();

            assertThat(resultat.rapide()).isZero();
            assertThat(resultat.lent()).isEqualTo(1);
        }

        /**
         * Le stock d'un produit est la somme de ses emplacements : compter chaque emplacement à part
         * le classerait deux fois, et mesurerait ses ventes contre une fraction de son stock.
         */
        @Test
        @DisplayName("un produit rangé à deux emplacements est classé une fois, sur son stock total")
        void stockSurDeuxEmplacements() {
            Produit produit = produitEnStock(2);
            stockEnReserve(produit, 2);
            venduRecemment(produit, 10); // 10 / 4 → normal ; 10 / 2 par emplacement aurait dit rapide
            viderLeCache();

            RotationStockDTO resultat = services.responsableCommandeDashboardService.getRotationStock();

            assertThat(resultat.normal()).isEqualTo(1);
            assertThat(resultat.rapide() + resultat.lent()).isZero();
            assertThat(resultat.rotationMoyenne()).isEqualTo(2.5);
        }

        @Test
        @DisplayName("base vierge : rotation nulle, aucun produit classé")
        void baseVierge() {
            RotationStockDTO resultat = services.responsableCommandeDashboardService.getRotationStock();

            assertThat(resultat.rotationMoyenne()).isZero();
            assertThat(resultat.rapide()).isZero();
            assertThat(resultat.normal()).isZero();
            assertThat(resultat.lent()).isZero();
        }
    }

    // ===== suggestions de réapprovisionnement =====

    /**
     * La tuile lit SEMOIS ({@code v_semois_suggestion}), comme l'écran Commande et le badge « À commander » : un produit
     * configuré, qui se vend (VMM non nulle), et dont le stock est sous l'objectif.
     */
    @Nested
    @DisplayName("Suggestions de réapprovisionnement")
    class SuggestionsReappro {

        @Test
        @DisplayName("propose un produit sous son stock objectif, pas un produit au-dessus")
        void seulementSousLObjectif() {
            Produit sousObjectif = produitSemois(unique("SOUS OBJECTIF"), 5, 10, 4, 20);
            produitSemois(unique("AU DESSUS"), 50, 10, 4, 20);
            viderLeCache();

            List<SuggestionReapproDTO> suggestions =
                    services.responsableCommandeDashboardService.getSuggestionsReappro();

            assertThat(suggestions).singleElement().satisfies(s -> {
                assertThat(s.produitId()).isEqualTo(sousObjectif.getId().longValue());
                assertThat(s.stockActuel()).isEqualTo(5);
                assertThat(s.quantiteSuggeree()).isEqualTo(15); // objectif 20 − stock 5
                assertThat(s.niveau()).isEqualTo("A_REASSORTIR");
            });
            assertThat(services.responsableCommandeDashboardService.compterSuggestionsReappro())
                    .isEqualTo(1);
        }

        @Test
        @DisplayName("un produit qui ne se vend pas n'est jamais proposé, même en rupture")
        void sansVenteJamaisPropose() {
            produitSemois(unique("DORMANT"), 0, 0, 4, 20);
            viderLeCache();

            assertThat(services.responsableCommandeDashboardService.getSuggestionsReappro())
                    .isEmpty();
        }

        @Test
        @DisplayName("les ruptures d'abord, puis l'urgent (sous la marge de sécurité), puis le réassort")
        void ordreParNiveau() {
            produitSemois(unique("REASSORT"), 8, 10, 4, 20);
            produitSemois(unique("URGENT"), 2, 10, 4, 20);
            produitSemois(unique("RUPTURE"), 0, 10, 4, 20);
            viderLeCache();

            assertThat(services.responsableCommandeDashboardService.getSuggestionsReappro())
                    .extracting(SuggestionReapproDTO::niveau)
                    .containsExactly("RUPTURE", "URGENT", "A_REASSORTIR");
        }

        @Test
        @DisplayName("rattache la suggestion au fournisseur principal du produit")
        void rattacheAuFournisseur() {
            Produit produit = produitSemois(unique("SOUS OBJECTIF"), 2, 10, 4, 20);
            Fournisseur laborex = fournisseur("LABOREX " + unique(""));
            referencement(produit, laborex);
            viderLeCache();

            SuggestionReapproDTO suggestion = services.responsableCommandeDashboardService
                    .getSuggestionsReappro()
                    .getFirst();

            assertThat(suggestion.fournisseurId()).isEqualTo(laborex.getId().longValue());
            assertThat(suggestion.fournisseurName()).startsWith("LABOREX");
        }

        @Test
        @DisplayName("base vierge : aucune suggestion")
        void baseVierge() {
            assertThat(services.responsableCommandeDashboardService.getSuggestionsReappro())
                    .isEmpty();
            assertThat(services.responsableCommandeDashboardService.compterSuggestionsReappro())
                    .isZero();
        }
    }

    /**
     * Un conditionnement en stock au rayon, avec sa configuration SEMOIS calculée : la vue ne lit que les produits
     * configurés, hors produits de détail.
     */
    private Produit produitSemois(String libelle, int stock, int vmm, int margeSecurite, int stockObjectif) {
        Produit produit = produit(libelle, 0);
        produit.setTypeProduit(com.kobe.warehouse.domain.enumeration.TypeProduit.PACKAGE);
        em.merge(produit);
        stock(produit, stock);
        referencement(produit, fournisseur("FRS " + unique("")));
        com.kobe.warehouse.domain.SemoisConfiguration configuration =
                new com.kobe.warehouse.domain.SemoisConfiguration();
        configuration.setProduit(produit);
        configuration.setMagasin(magasin);
        configuration.setVmmCalcule(vmm);
        configuration.setMargeSecurite(margeSecurite);
        configuration.setStockObjectifCalcule(stockObjectif);
        em.persist(configuration);
        em.flush();
        return produit;
    }

    // ===== fabriques locales =====

    /** Un produit référencé, en stock au rayon, avec un seuil mini hors de portée des suggestions. */
    /** Second emplacement du produit (réserve, id 3 du référentiel) : le rayon est déjà pris par {@link #stock}. */
    private void stockEnReserve(Produit produit, int quantite) {
        com.kobe.warehouse.domain.StockProduit stock = new com.kobe.warehouse.domain.StockProduit();
        stock.setProduit(produit);
        stock.setStorage(em.find(com.kobe.warehouse.domain.Storage.class, 3));
        stock.setQtyStock(quantite);
        stock.setQtyVirtual(quantite);
        stock.setQtyUG(0);
        stock.setCreatedAt(java.time.LocalDateTime.now());
        stock.setUpdatedAt(java.time.LocalDateTime.now());
        em.persist(stock);
        em.flush();
    }

    /** Un conditionnement : la rotation, comme le rapport, ne compte pas les produits de détail. */
    private Produit produitEnStock(int quantite) {
        Produit produit = produit(unique("ROTATION"), 0);
        produit.setTypeProduit(com.kobe.warehouse.domain.enumeration.TypeProduit.PACKAGE);
        em.merge(produit);
        stock(produit, quantite);
        referencement(produit, fournisseur("FRS " + unique("")));
        return produit;
    }

    private void venduRecemment(Produit produit, int quantite) {
        venduLe(produit, quantite, LocalDate.now());
    }

    private void venduLe(Produit produit, int quantite, LocalDate date) {
        ligneDeVente(
                vente(
                        caisseOuverte(0L),
                        com.kobe.warehouse.domain.enumeration.NatureVente.COMPTANT,
                        0,
                        0,
                        false,
                        null,
                        date),
                produit,
                quantite);
    }
}
