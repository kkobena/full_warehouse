package com.kobe.warehouse.service.stock.integration;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.lenient;

import com.kobe.warehouse.domain.Commande;
import com.kobe.warehouse.domain.Dci;
import com.kobe.warehouse.domain.FournisseurProduit;
import com.kobe.warehouse.domain.Produit;
import com.kobe.warehouse.domain.ProduitDci;
import com.kobe.warehouse.domain.Rayon;
import com.kobe.warehouse.domain.RayonProduit;
import com.kobe.warehouse.domain.enumeration.OrderStatut;
import com.kobe.warehouse.repository.CustomizedProductRepository;
import com.kobe.warehouse.repository.MagasinRepository;
import com.kobe.warehouse.repository.OrderLineRepository;
import com.kobe.warehouse.repository.SalesLineRepository;
import com.kobe.warehouse.repository.SuggestionLineRepository;
import com.kobe.warehouse.service.EtatProduitServiceImpl;
import com.kobe.warehouse.service.dto.EtatProduit;
import com.kobe.warehouse.service.dto.ProduitCriteria;
import com.kobe.warehouse.service.dto.ProduitDTO;
import com.kobe.warehouse.test.IntegrationPostgresDatabase;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;

/**
 * Le catalogue (liste paginée et liste lite) : ses critères sur les collections du produit sont des sous-requêtes
 * depuis V2.1.73, sans DISTINCT. Un produit doit y figurer une seule fois, même avec plusieurs références
 * fournisseur, plusieurs stocks ou plusieurs molécules, et le total de la page doit compter des produits, non des
 * lignes de jointure.
 */
@DisplayName("Catalogue des produits sur PostgreSQL")
class CatalogueProduitsIntegrationTest extends AbstractStockIntegrationTest {

    private static final PageRequest PAGE = PageRequest.of(0, 50);

    private CustomizedProductRepository catalogue;
    private EtatProduitServiceImpl etatProduitService;
    private String prefixe;
    private Produit doubleReference;
    private Produit simple;
    private Produit horsRayon;
    private FournisseurProduit secondeReference;
    private Rayon rayonCatalogue;
    private Dci dci;

    @BeforeEach
    void preparerLeCatalogue() {
        lenient()
                .when(services.appConfigurationService.getNombreJourRetentionCommande())
                .thenReturn(30);
        etatProduitService = new EtatProduitServiceImpl(
                IntegrationPostgresDatabase.bean(SuggestionLineRepository.class),
                IntegrationPostgresDatabase.bean(OrderLineRepository.class),
                services.appConfigurationService);
        catalogue = new CustomizedProductRepository(
                services.stockProduitRepository,
                services.produitRepository,
                services.storageService,
                etatProduitService,
                IntegrationPostgresDatabase.bean(SalesLineRepository.class),
                IntegrationPostgresDatabase.bean(OrderLineRepository.class),
                em,
                IntegrationPostgresDatabase.bean(MagasinRepository.class));

        // Un préfixe que rien d'autre dans la base ne porte
        prefixe = "QZCAT" + System.nanoTime() % 1_000_000;
        doubleReference = produit(prefixe + " DOUBLE REFERENCE");
        FournisseurProduit premiere = fournisseurProduit(doubleReference);
        secondeReference = fournisseurProduit(doubleReference);
        secondeReference.setCodeCip(prefixe + "CIP2");
        premiere.setCodeCip(prefixe + "CIP1");
        stock(doubleReference, rayon, 5);
        stock(doubleReference, reserve, 7);

        simple = produit(prefixe + " SIMPLE");
        fournisseurProduit(simple);
        stock(simple, rayon, 0);

        horsRayon = produit(prefixe + " HORS RAYON");
        fournisseurProduit(horsRayon);
        stock(horsRayon, reserve, 3);

        rayonCatalogue = new Rayon();
        rayonCatalogue.setCode("RQZCAT");
        rayonCatalogue.setLibelle(unique("RAYON CATALOGUE"));
        rayonCatalogue.setStorage(rayon);
        em.persist(rayonCatalogue);
        for (Produit p : List.of(doubleReference, simple)) {
            em.persist(new RayonProduit().setProduit(p).setRayon(rayonCatalogue));
        }

        dci = new Dci();
        dci.setCode(unique("DCI"));
        dci.setLibelle(prefixe + "MOLECULE");
        em.persist(dci);
        // Deux molécules du même produit : l'association ne doit pas le dédoubler
        Dci seconde = new Dci();
        seconde.setCode(unique("DCI"));
        seconde.setLibelle(prefixe + "MOLECULE BIS");
        em.persist(seconde);
        em.persist(new ProduitDci(doubleReference, dci, 1));
        em.persist(new ProduitDci(doubleReference, seconde, 2));
        viderLeCache();
    }

    private List<Integer> ids(List<ProduitDTO> produits) {
        return produits.stream().map(ProduitDTO::getId).toList();
    }

    private Page<ProduitDTO> chercher(ProduitCriteria criteres) throws Exception {
        return catalogue.findAll(criteres.setMagasinId(MAGASIN_ID), PAGE);
    }

    @Test
    void unProduitAPlusieursReferencesStocksEtMoleculesNeFigureQuUneFois() throws Exception {
        Page<ProduitDTO> page = chercher(new ProduitCriteria().setSearch(prefixe));

        assertEquals(
                List.of(doubleReference.getId(), horsRayon.getId(), simple.getId()),
                ids(page.getContent()),
                "par libellé, triés, sans doublon");
        assertEquals(3, page.getTotalElements(), "le total compte des produits");
    }

    @Test
    void chaqueCritereDeLaListePaginee() throws Exception {
        assertEquals(
                List.of(doubleReference.getId()),
                ids(chercher(new ProduitCriteria().setSearch(prefixe.toLowerCase() + "cip2"))
                        .getContent()),
                "par début de code CIP, la casse ignorée");
        assertEquals(
                List.of(doubleReference.getId()),
                ids(chercher(new ProduitCriteria().setSearch(prefixe + "MOLECULE"))
                        .getContent()),
                "par début de molécule, une fois malgré ses deux molécules");
        assertEquals(
                List.of(doubleReference.getId()),
                ids(chercher(new ProduitCriteria().setDciId(dci.getId())).getContent()),
                "par molécule");

        Page<ProduitDTO> duRayon = chercher(new ProduitCriteria().setRayonId(rayonCatalogue.getId()));
        assertEquals(List.of(doubleReference.getId(), simple.getId()), ids(duRayon.getContent()), "par rayon");
        assertEquals(2, duRayon.getTotalElements());

        Page<ProduitDTO> enReserve =
                chercher(new ProduitCriteria().setSearch(prefixe).setStorageId(STORAGE_RESERVE_ID));
        assertEquals(
                List.of(doubleReference.getId(), horsRayon.getId()), ids(enReserve.getContent()), "par emplacement");
        assertEquals(2, enReserve.getTotalElements());
    }

    @Test
    void laListeLiteFiltreParEmplacementEtNonParMagasin() {
        // Le magasin et l'emplacement de rayon ont tous deux l'identifiant 1 : seule la réserve (3) révèle la
        // comparaison d'origine de l'emplacement au magasin, qui ne retenait alors aucun produit.
        List<ProduitDTO> enReserve = catalogue.productsLiteList(
                new ProduitCriteria()
                        .setSearch(prefixe)
                        .setStorageId(STORAGE_RESERVE_ID)
                        .setMagasinId(MAGASIN_ID),
                PAGE);
        assertEquals(List.of(doubleReference.getId(), horsRayon.getId()), ids(enReserve));

        assertEquals(
                List.of(doubleReference.getId(), horsRayon.getId(), simple.getId()),
                ids(catalogue.productsLiteList(new ProduitCriteria().setSearch(prefixe), PAGE)),
                "sans doublon malgré les deux références");
        assertEquals(
                List.of(doubleReference.getId()),
                ids(catalogue.productsLiteList(new ProduitCriteria().setSearch(prefixe + "CIP2"), PAGE)));
    }

    @Test
    void lEtatDeLaPageEstCeluiCalculeProduitParProduit() throws Exception {
        // Une commande transmise en attente, une commande reçue et une suggestion, sur des produits différents
        Commande envoyee = commande(secondeReference.getFournisseur(), OrderStatut.REQUESTED);
        envoyee.setDateEnvoi(LocalDateTime.now());
        ligneDeCommande(envoyee, secondeReference, 4, 0);
        FournisseurProduit refSimple = services.produitRepository
                .findById(simple.getId())
                .orElseThrow()
                .getFournisseurProduitPrincipal();
        ligneDeCommande(commande(refSimple.getFournisseur(), OrderStatut.RECEIVED), refSimple, 2, 2);
        em.createNativeQuery("""
                insert into suggestion (id, created_at, updated_at, fournisseur_id, magasin_id, statut, type_suggession)
                values (990001, now(), now(), :fournisseur, 1, 'OPEN', 'AUTO')""")
                .setParameter("fournisseur", refSimple.getFournisseur().getId())
                .executeUpdate();
        em.createNativeQuery("""
                insert into suggestion_line (id, created_at, updated_at, fournisseur_produit_id, suggestion_id)
                values (990001, now(), now(), :fp, 990001)""").setParameter("fp", refSimple.getId()).executeUpdate();
        viderLeCache();

        List<ProduitDTO> page =
                chercher(new ProduitCriteria().setSearch(prefixe)).getContent();
        Map<Integer, EtatProduit> attendus = new HashMap<>();
        for (ProduitDTO dto : page) {
            attendus.put(dto.getId(), etatProduitService.getEtatProduit(dto.getId(), dto.getTotalQuantity()));
        }
        for (ProduitDTO dto : page) {
            assertEquals(attendus.get(dto.getId()), dto.getEtatProduit(), "état du produit " + dto.getId());
        }
        assertTrue(attendus.get(doubleReference.getId()).enCommande(), "la commande transmise est vue");
        assertTrue(attendus.get(simple.getId()).entree(), "la réception est vue");
        assertTrue(attendus.get(simple.getId()).enSuggestion(), "la suggestion est vue");
    }
}
