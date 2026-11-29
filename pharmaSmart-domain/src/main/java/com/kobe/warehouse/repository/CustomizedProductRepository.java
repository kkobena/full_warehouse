package com.kobe.warehouse.repository;

import static java.util.Objects.nonNull;

import com.kobe.warehouse.domain.Dci_;
import com.kobe.warehouse.domain.FamilleProduit;
import com.kobe.warehouse.domain.FamilleProduit_;
import com.kobe.warehouse.domain.FormProduit;
import com.kobe.warehouse.domain.FormProduit_;
import com.kobe.warehouse.domain.Fournisseur;
import com.kobe.warehouse.domain.FournisseurProduit;
import com.kobe.warehouse.domain.FournisseurProduit_;
import com.kobe.warehouse.domain.Fournisseur_;
import com.kobe.warehouse.domain.GammeProduit;
import com.kobe.warehouse.domain.GammeProduit_;
import com.kobe.warehouse.domain.Laboratoire;
import com.kobe.warehouse.domain.Laboratoire_;
import com.kobe.warehouse.domain.Magasin;
import com.kobe.warehouse.domain.Produit;
import com.kobe.warehouse.domain.ProduitDci;
import com.kobe.warehouse.domain.ProduitDci_;
import com.kobe.warehouse.domain.Produit_;
import com.kobe.warehouse.domain.RayonProduit;
import com.kobe.warehouse.domain.RayonProduit_;
import com.kobe.warehouse.domain.Rayon_;
import com.kobe.warehouse.domain.StockProduit;
import com.kobe.warehouse.domain.StockProduit_;
import com.kobe.warehouse.domain.Storage;
import com.kobe.warehouse.domain.Storage_;
import com.kobe.warehouse.domain.Tableau_;
import com.kobe.warehouse.domain.Tva;
import com.kobe.warehouse.domain.Tva_;
import com.kobe.warehouse.domain.enumeration.CodeRemise;
import com.kobe.warehouse.domain.enumeration.OrderStatut;
import com.kobe.warehouse.domain.enumeration.SalesStatut;
import com.kobe.warehouse.domain.enumeration.TypeProduit;
import com.kobe.warehouse.service.EtatProduitService;
import com.kobe.warehouse.service.StorageService;
import com.kobe.warehouse.service.dto.EtatProduit;
import com.kobe.warehouse.service.dto.ProduitCriteria;
import com.kobe.warehouse.service.dto.ProduitDTO;
import com.kobe.warehouse.service.dto.StockProduitDTO;
import com.kobe.warehouse.service.dto.builder.ProduitBuilder;
import com.kobe.warehouse.service.dto.projection.LastDateProjection;
import jakarta.persistence.EntityManager;
import jakarta.persistence.TypedQuery;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Join;
import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.SetJoin;
import jakarta.persistence.criteria.Subquery;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import org.apache.commons.lang3.ObjectUtils;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

@Service
@Transactional
public class CustomizedProductRepository implements CustomizedProductService {

    private final Logger LOG = LoggerFactory.getLogger(CustomizedProductRepository.class);
    private final StockProduitRepository stockProduitRepository;

    private final ProduitRepository produitRepository;

    private final StorageService storageService;
    private final EtatProduitService etatProduitService;
    private final SalesLineRepository salesLineRepository;
    private final OrderLineRepository orderLineRepository;

    private final EntityManager em;
    private final MagasinRepository magasinRepository;

    public CustomizedProductRepository(
            StockProduitRepository stockProduitRepository,
            ProduitRepository produitRepository,
            StorageService storageService,
            EtatProduitService etatProduitService,
            SalesLineRepository salesLineRepository,
            OrderLineRepository orderLineRepository,
            EntityManager em,
            MagasinRepository magasinRepository) {
        this.stockProduitRepository = stockProduitRepository;
        this.produitRepository = produitRepository;
        this.storageService = storageService;
        this.etatProduitService = etatProduitService;
        this.salesLineRepository = salesLineRepository;
        this.orderLineRepository = orderLineRepository;
        this.em = em;
        this.magasinRepository = magasinRepository;
    }

    @Override
    public void save(StockProduitDTO dto) throws Exception {
        StockProduit stockProduit = buildStockProduitFromStockProduitDTO(dto);
        Produit produit = findProduitById(dto.getProduitId())
                .orElseThrow(() -> new Exception("Le produit n'existe pas " + dto.getProduitId()));
        stockProduit.setProduit(produit);
        stockProduitRepository.save(stockProduit);
    }

    @Override
    @Transactional(readOnly = true)
    public LocalDateTime lastSale(ProduitCriteria produitCriteria) {
        return fromLastDateProjection(salesLineRepository.findLastUpdatedAtByProduitIdAndSalesStatut(
                produitCriteria.getId(), SalesStatut.CLOSED.name()));
    }

    @Override
    @Transactional(readOnly = true)
    public LocalDateTime lastOrder(ProduitCriteria produitCriteria) {
        return fromLastDateProjection(orderLineRepository.findLastUpdatedAtByFournisseurProduitProduitId(
                produitCriteria.getId(), OrderStatut.CLOSED.name()));
    }

    private LocalDateTime fromLastDateProjection(LastDateProjection lastDateProjection) {
        return Optional.ofNullable(lastDateProjection)
                .map(LastDateProjection::getUpdatedAt)
                .orElse(null);
    }

    @Override
    public List<ProduitDTO> lite(ProduitCriteria produitCriteria) {
        Magasin magasin = storageService.getConnectedUserMagasin();
        CriteriaBuilder cb = em.getCriteriaBuilder();
        CriteriaQuery<Produit> cq = cb.createQuery(Produit.class);
        Root<Produit> root = cq.from(Produit.class);
        cq.select(root).orderBy(cb.asc(root.get(Produit_.libelle)));
        List<Predicate> predicates = produitPredicate(cb, cq, root, produitCriteria);
        cq.where(cb.and(predicates.toArray(new Predicate[0])));
        TypedQuery<Produit> q = em.createQuery(cq);

        return q.getResultList().stream()
                .map(p -> ProduitBuilder.fromProduitWithRequiredParentRelation(p, magasin.getId()))
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<ProduitDTO> findAll(ProduitCriteria produitCriteria) throws Exception {
        Magasin magasin = storageService.getConnectedUserMagasin();
        CriteriaBuilder cb = em.getCriteriaBuilder();
        CriteriaQuery<Produit> cq = cb.createQuery(Produit.class);
        Root<Produit> root = cq.from(Produit.class);
        root.fetch(Produit_.stockProduits, JoinType.LEFT);
        cq.select(root).distinct(true).orderBy(cb.asc(root.get(Produit_.libelle)));
        List<Predicate> predicates = rechercheProduitPredicate(cb, root, produitCriteria);
        cq.where(cb.and(predicates.toArray(new Predicate[0])));
        TypedQuery<Produit> q = em.createQuery(cq);
        return q.getResultList().stream()
                .map(p -> ProduitBuilder.fromProduit(p, magasin.getId()))
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<Produit> find(ProduitCriteria produitCriteria) {
        CriteriaBuilder cb = em.getCriteriaBuilder();
        CriteriaQuery<Produit> cq = cb.createQuery(Produit.class);
        Root<Produit> root = cq.from(Produit.class);
        root.fetch(Produit_.stockProduits, JoinType.LEFT);
        cq.select(root).distinct(true).orderBy(cb.asc(root.get(Produit_.libelle)));
        List<Predicate> predicates = rechercheProduitPredicate(cb, root, produitCriteria);
        cq.where(cb.and(predicates.toArray(new Predicate[0])));
        TypedQuery<Produit> q = em.createQuery(cq);
        return q.getResultList();
    }

    @Override
    @Transactional(readOnly = true)
    public Page<ProduitDTO> findAll(ProduitCriteria produitCriteria, Pageable pageable) throws Exception {
        Magasin magasin;
        if (nonNull(produitCriteria.getMagasinId())) {
            magasin = magasinRepository.getReferenceById(produitCriteria.getMagasinId());
        } else {
            magasin = storageService.getConnectedUserMagasin();
            produitCriteria.setMagasinId(magasin.getId());
        }

        Storage userStorage = magasin.getPrimaryStorage();

        // Lus une fois pour le comptage et la page
        List<Integer> emplacements = listerEmplacementsDuMagasin(produitCriteria.getMagasinId());
        long total = 0;
        if (pageable.isPaged()) {
            total = findAllCount(produitCriteria, emplacements);
        }

        return new PageImpl<>(
                getProduits(produitCriteria, magasin, userStorage, pageable, emplacements), pageable, total);
    }

    // TODO: refactorise pour utiliser une requete sql native, pour plus de performance, eviter les requete multiples
    private List<ProduitDTO> getProduits(
            ProduitCriteria produitCriteria,
            Magasin magasin,
            Storage userStorage,
            Pageable pageable,
            List<Integer> emplacements) {
        List<ProduitDTO> list = new ArrayList<>();
        CriteriaBuilder cb = em.getCriteriaBuilder();
        CriteriaQuery<Produit> cq = cb.createQuery(Produit.class);
        Root<Produit> root = cq.from(Produit.class);
        cq.select(root).orderBy(cb.asc(root.get(Produit_.libelle)));
        List<Predicate> predicates = produitPredicate(cb, cq, root, produitCriteria, emplacements);
        cq.where(cb.and(predicates.toArray(new Predicate[0])));
        TypedQuery<Produit> q = em.createQuery(cq);
        if (pageable.isPaged()) {
            q.setFirstResult((int) pageable.getOffset());
            q.setMaxResults(pageable.getPageSize());
        }

        q.getResultList()
                .forEach(p -> list.add(ProduitBuilder.buildFromProduit(
                        p,
                        magasin,
                        p.getStockProduits().stream()
                                .filter(s -> s.getStorage().equals(userStorage))
                                .findFirst()
                                .orElse(null))));

        // État de toute la page en une requête, et non trois par produit.
        if (!produitCriteria.isDepot() && !list.isEmpty()) {
            Map<Integer, Integer> stockParProduit = new HashMap<>();
            list.forEach(dto -> stockParProduit.put(dto.getId(), dto.getTotalQuantity()));
            Map<Integer, EtatProduit> etats = this.etatProduitService.calculerEtatsProduits(stockParProduit);
            list.forEach(dto -> dto.setEtatProduit(etats.get(dto.getId())));
        }

        // Enrichissement batch : couvertureStockJours des seuls produits de la page (formule de v_stock_rotation)
        if (!list.isEmpty()) {
            List<Integer> ids = list.stream().map(ProduitDTO::getId).toList();
            List<Object[]> rotationRows = em.createNativeQuery(
                            "SELECT c.produit_id, c.couverture_stock_jours FROM couverture_stock_produits(ARRAY(SELECT p.id FROM produit p WHERE p.id IN (:ids))) c")
                    .setParameter("ids", ids)
                    .getResultList();
            Map<Integer, Integer> couvertureMap = new HashMap<>();
            for (Object[] row : rotationRows) {
                if (row[1] != null) {
                    couvertureMap.put(((Number) row[0]).intValue(), ((Number) row[1]).intValue());
                }
            }
            list.forEach(dto -> dto.setCouvertureStockJours(couvertureMap.get(dto.getId())));
        }

        return list;
    }

    @Override
    public Optional<ProduitDTO> findOneById(Integer produitId) {
        Magasin magasin = storageService.getConnectedUserMagasin();
        Storage userStorage = storageService.getDefaultConnectedUserMainStorage();
        return produitRepository
                .findById(produitId)
                .map(p -> ProduitBuilder.buildFromProduit(
                        p,
                        magasin,
                        p.getStockProduits().stream()
                                .filter(s -> s.getStorage().equals(userStorage))
                                .findFirst()
                                .orElse(null)));
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<FournisseurProduit> getFournisseurProduitByCriteria(String criteteria, Integer fournisseurId) {
        try {
            CriteriaBuilder cb = em.getCriteriaBuilder();
            CriteriaQuery<FournisseurProduit> cq = cb.createQuery(FournisseurProduit.class);
            Root<FournisseurProduit> root = cq.from(FournisseurProduit.class);
            cq.select(root);
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.or(
                    cb.like(root.get(FournisseurProduit_.codeCip), criteteria),
                    cb.like(root.get(FournisseurProduit_.codeEan), criteteria),
                    cb.like(root.get(FournisseurProduit_.produit).get(Produit_.codeEanLaboratoire), criteteria),
                    cb.like(root.get(FournisseurProduit_.produit).get(Produit_.libelle), criteteria)));
            Subquery<Integer> parentSq = cq.subquery(Integer.class);
            Root<Fournisseur> fRoot = parentSq.from(Fournisseur.class);
            parentSq.select(fRoot.get(Fournisseur_.parent).get(Fournisseur_.id))
                    .where(cb.and(
                            cb.equal(fRoot.get(Fournisseur_.id), fournisseurId),
                            cb.isNotNull(fRoot.get(Fournisseur_.parent))));
            predicates.add(cb.or(
                    cb.equal(root.get(FournisseurProduit_.fournisseur).get(Fournisseur_.id), fournisseurId),
                    cb.equal(root.get(FournisseurProduit_.fournisseur).get(Fournisseur_.id), parentSq)));
            predicates.add(cb.isNull(root.get(FournisseurProduit_.produit).get(Produit_.parent)));
            cq.where(cb.and(predicates.toArray(new Predicate[0])));
            TypedQuery<FournisseurProduit> q = em.createQuery(cq);
            q.setMaxResults(1);
            return Optional.ofNullable(q.getSingleResult());
        } catch (Exception e) {
            return Optional.empty();
        }
    }

    /**
     * Les critères du catalogue. Ceux qui portent sur une collection du produit (références fournisseur, molécules,
     * stocks, rayons) sont des sous-requêtes, non des jointures : une jointure multiplie les lignes du produit,
     * qu'un DISTINCT sur toutes ses colonnes devait ensuite dédoublonner avant le tri — sur tout le catalogue, pour
     * n'en garder qu'une page.
     */
    private List<Predicate> produitPredicate(
            CriteriaBuilder cb, CriteriaQuery<?> cq, Root<Produit> root, ProduitCriteria produitCriteria) {
        return produitPredicate(cb, cq, root, produitCriteria, null);
    }

    /** @param emplacementsDuMagasin ceux du magasin du critère s'ils sont déjà lus, sinon {@code null} */
    private List<Predicate> produitPredicate(
            CriteriaBuilder cb,
            CriteriaQuery<?> cq,
            Root<Produit> root,
            ProduitCriteria produitCriteria,
            List<Integer> emplacementsDuMagasin) {
        List<Predicate> predicates = new ArrayList<>();
        if (StringUtils.hasLength(produitCriteria.getSearch())) {
            String search = produitCriteria.getSearch().toUpperCase() + "%";
            // Les produits candidats d'abord, chaque critère par son index : le OR des critères, entre plusieurs
            // tables, n'en sert aucun, et PostgreSQL l'estime à une grande part du catalogue.
            List<Integer> candidats = listerProduitsParPrefixe(search);
            if (candidats.size() <= MAX_CANDIDATS_RECHERCHE) {
                predicates.add(
                        candidats.isEmpty()
                                ? cb.disjunction()
                                : root.get(Produit_.id).in(candidats));
            } else {
                // Un préfixe qui retient une grande part du catalogue : le parcours complet est alors le bon plan.
                predicates.add(predicatRechercheParPrefixe(cb, cq, root, search));
            }
        }
        if (produitCriteria.getMagasinId() != null
                || produitCriteria.getStorageId() != null
                || produitCriteria.getRayonId() != null) {
            // Un stock du produit, dans le magasin et l'emplacement demandés
            Subquery<Integer> enStock = cq.subquery(Integer.class);
            Root<StockProduit> st = enStock.from(StockProduit.class);
            List<Predicate> stock = new ArrayList<>();
            stock.add(cb.equal(st.get(StockProduit_.produit), root));
            if (produitCriteria.getMagasinId() != null) {
                // Les emplacements du magasin en liste, non par une jointure sur storage : PostgreSQL estime alors
                // juste, par les statistiques de stock_produit.storage_id, que presque tout le catalogue est retenu,
                // et lit la page dans l'ordre de l'index du libellé au lieu de trier tout le catalogue.
                List<Integer> emplacements = emplacementsDuMagasin != null
                        ? emplacementsDuMagasin
                        : listerEmplacementsDuMagasin(produitCriteria.getMagasinId());
                stock.add(
                        emplacements.isEmpty()
                                ? cb.disjunction()
                                : st.get(StockProduit_.storage).get(Storage_.id).in(emplacements));
            }
            if (produitCriteria.getStorageId() != null) {
                stock.add(cb.equal(st.get(StockProduit_.storage).get(Storage_.id), produitCriteria.getStorageId()));
            }
            enStock.select(st.get(StockProduit_.id)).where(stock.toArray(new Predicate[0]));
            predicates.add(cb.exists(enStock));
        }
        if (produitCriteria.getRayonId() != null) {
            predicates.add(cb.exists(produitDuRayon(cb, cq, root, produitCriteria.getRayonId())));
        }
        if (!ObjectUtils.isEmpty(produitCriteria.getStatus())) {
            predicates.add(cb.equal(root.get(Produit_.status), produitCriteria.getStatus()));
        }

        if (produitCriteria.getFamilleId() != null) {
            Join<Produit, FamilleProduit> familleJoin = root.join(Produit_.FAMILLE, JoinType.INNER);
            predicates.add(cb.equal(familleJoin.get(FamilleProduit_.id), produitCriteria.getFamilleId()));
        }
        if (produitCriteria.getLaboratoireId() != null) {
            Join<Produit, Laboratoire> laboratoireIdJoin = root.join(Produit_.LABORATOIRE, JoinType.INNER);
            predicates.add(cb.equal(laboratoireIdJoin.get(Laboratoire_.id), produitCriteria.getLaboratoireId()));
        }
        if (produitCriteria.getGammeId() != null) {
            Join<Produit, GammeProduit> gammeJoin = root.join(Produit_.GAMME, JoinType.INNER);
            predicates.add(cb.equal(gammeJoin.get(GammeProduit_.id), produitCriteria.getGammeId()));
        }
        if (produitCriteria.getFormeId() != null) {
            Join<Produit, FormProduit> formeJoin = root.join(Produit_.FORME, JoinType.INNER);
            predicates.add(cb.equal(formeJoin.get(FormProduit_.id), produitCriteria.getFormeId()));
        }
        if (produitCriteria.getTvaId() != null) {
            Join<Produit, Tva> tvaJoin = root.join(Produit_.TVA, JoinType.INNER);
            predicates.add(cb.equal(tvaJoin.get(Tva_.id), produitCriteria.getTvaId()));
        }
        if (produitCriteria.getTypeProduit() != null) {
            predicates.add(cb.equal(root.get(Produit_.typeProduit), produitCriteria.getTypeProduit()));
        }
        if (produitCriteria.getDeconditionne() != null) {
            if (produitCriteria.getDeconditionne()) {
                predicates.add(cb.equal(root.get(Produit_.typeProduit), TypeProduit.DETAIL));
            }
        }
        if (produitCriteria.getDeconditionnable() != null) {
            if (produitCriteria.getDeconditionnable()) {
                predicates.add(cb.isTrue(root.get(Produit_.deconditionnable)));
            } else {
                predicates.add(cb.isFalse(root.get(Produit_.deconditionnable)));
            }
        }
        if (produitCriteria.getDateperemption() != null) {
            if (produitCriteria.getDateperemption()) {
                predicates.add(cb.isTrue(root.get(Produit_.checkExpiryDate)));
            } else {
                predicates.add(cb.isFalse(root.get(Produit_.checkExpiryDate)));
            }
        }
        if (produitCriteria.getTableauId() != null) {
            predicates.add(cb.equal(root.get(Produit_.tableau).get(Tableau_.id), produitCriteria.getTableauId()));
        }
        if (produitCriteria.getTableauNot() != null) {
            predicates.add(cb.or(
                    cb.isNull(root.get(Produit_.tableau).get(Tableau_.id)),
                    cb.notEqual(root.get(Produit_.tableau).get(Tableau_.id), produitCriteria.getTableauNot())));
        }
        if (Objects.nonNull(produitCriteria.getRemisable())) {
            predicates.add(cb.notEqual(root.get(Produit_.codeRemise), CodeRemise.NONE));
        }

        if (Objects.nonNull(produitCriteria.getDciId())) {
            Subquery<Integer> avecDci = cq.subquery(Integer.class);
            Root<ProduitDci> produitDci = avecDci.from(ProduitDci.class);
            avecDci.select(produitDci.get(ProduitDci_.id))
                    .where(
                            cb.equal(produitDci.get(ProduitDci_.produit), root),
                            cb.equal(produitDci.get(ProduitDci_.dci).get(Dci_.id), produitCriteria.getDciId()));
            predicates.add(cb.exists(avecDci));
        }
        if (Objects.nonNull(produitCriteria.getCodeRemise())) {
            predicates.add(cb.equal(root.get(Produit_.codeRemise), produitCriteria.getCodeRemise()));
        }
        return predicates;
    }

    /** Au-delà, la recherche filtre le catalogue directement au lieu de passer par la liste des candidats. */
    private static final int MAX_CANDIDATS_RECHERCHE = 2_000;

    /**
     * Les produits dont un critère de recherche commence par {@code prefixe} (déjà en majuscules, suivi de %) :
     * code EAN ou CIP d'une référence fournisseur, libellé, EAN du laboratoire, molécule. Mêmes expressions que
     * {@link #predicatRechercheParPrefixe}, une requête indexée par critère ; au plus
     * {@code MAX_CANDIDATS_RECHERCHE + 1} : au-delà, la liste n'est pas utilisée.
     */
    @SuppressWarnings("unchecked")
    private List<Integer> listerProduitsParPrefixe(String prefixe) {
        List<Number> ids = em.createNativeQuery("""
                        SELECT fp.produit_id FROM fournisseur_produit fp WHERE upper(fp.code_ean) LIKE :prefixe
                        UNION SELECT fp.produit_id FROM fournisseur_produit fp WHERE upper(fp.code_cip) LIKE :prefixe
                        UNION SELECT p.id FROM produit p WHERE upper(p.libelle) LIKE :prefixe
                        UNION SELECT p.id FROM produit p WHERE upper(p.code_ean_labo) LIKE :prefixe
                        UNION SELECT pd.produit_id FROM produit_dci pd JOIN dci d ON d.id = pd.dci_id
                              WHERE upper(d.libelle) LIKE :prefixe
                        LIMIT :limite""")
                .setParameter("prefixe", prefixe)
                .setParameter("limite", MAX_CANDIDATS_RECHERCHE + 1)
                .getResultList();
        return ids.stream().map(Number::intValue).toList();
    }

    /**
     * Les candidats de la liste lite : ses critères à elle, sans les molécules, et l'EAN du laboratoire comparé tel
     * quel (la condition en majuscules ne sert qu'à atteindre l'index).
     */
    @SuppressWarnings("unchecked")
    private List<Integer> listerProduitsLiteParPrefixe(String prefixe) {
        List<Number> ids = em.createNativeQuery("""
                        SELECT fp.produit_id FROM fournisseur_produit fp WHERE upper(fp.code_ean) LIKE :prefixe
                        UNION SELECT fp.produit_id FROM fournisseur_produit fp WHERE upper(fp.code_cip) LIKE :prefixe
                        UNION SELECT p.id FROM produit p WHERE upper(p.libelle) LIKE :prefixe
                        UNION SELECT p.id FROM produit p
                              WHERE upper(p.code_ean_labo) LIKE :prefixe AND p.code_ean_labo LIKE :prefixe
                        LIMIT :limite""")
                .setParameter("prefixe", prefixe)
                .setParameter("limite", MAX_CANDIDATS_RECHERCHE + 1)
                .getResultList();
        return ids.stream().map(Number::intValue).toList();
    }

    private static Predicate predicatRechercheParPrefixe(
            CriteriaBuilder cb, CriteriaQuery<?> cq, Root<Produit> root, String search) {
        // Toutes les molécules d'une association : un produit est retenu si l'une d'elles commence par la saisie.
        Subquery<Integer> parDci = cq.subquery(Integer.class);
        Root<ProduitDci> produitDci = parDci.from(ProduitDci.class);
        parDci.select(produitDci.get(ProduitDci_.produit).get(Produit_.id))
                .where(cb.like(cb.upper(produitDci.get(ProduitDci_.dci).get(Dci_.libelle)), search));
        return cb.or(
                root.get(Produit_.id).in(produitsParCode(cb, cq, search)),
                cb.like(cb.upper(root.get(Produit_.libelle)), search),
                cb.like(cb.upper(root.get(Produit_.codeEanLaboratoire)), search),
                root.get(Produit_.id).in(parDci));
    }

    private List<Integer> listerEmplacementsDuMagasin(Integer magasinId) {
        return em.createQuery("SELECT s.id FROM Storage s WHERE s.magasin.id = :magasinId", Integer.class)
                .setParameter("magasinId", magasinId)
                .getResultList();
    }

    /** Les produits dont une référence fournisseur (code CIP ou EAN) commence par {@code prefixe}. */
    private static Subquery<Integer> produitsParCode(CriteriaBuilder cb, CriteriaQuery<?> cq, String prefixe) {
        Subquery<Integer> parCode = cq.subquery(Integer.class);
        Root<FournisseurProduit> fp = parCode.from(FournisseurProduit.class);
        parCode.select(fp.get(FournisseurProduit_.produit).get(Produit_.id))
                .where(cb.or(
                        cb.like(cb.upper(fp.get(FournisseurProduit_.codeEan)), prefixe),
                        cb.like(cb.upper(fp.get(FournisseurProduit_.codeCip)), prefixe)));
        return parCode;
    }

    private static Subquery<Integer> produitDuRayon(
            CriteriaBuilder cb, CriteriaQuery<?> cq, Root<Produit> root, Integer rayonId) {
        Subquery<Integer> duRayon = cq.subquery(Integer.class);
        Root<RayonProduit> rp = duRayon.from(RayonProduit.class);
        duRayon.select(rp.get(RayonProduit_.id))
                .where(
                        cb.equal(rp.get(RayonProduit_.produit), root),
                        cb.equal(rp.get(RayonProduit_.rayon).get(Rayon_.id), rayonId));
        return duRayon;
    }

    private long findAllCount(ProduitCriteria produitCriteria, List<Integer> emplacements) {
        CriteriaBuilder cb = em.getCriteriaBuilder();
        CriteriaQuery<Long> cq = cb.createQuery(Long.class);
        Root<Produit> root = cq.from(Produit.class);
        cq.select(cb.count(root));
        List<Predicate> predicates = produitPredicate(cb, cq, root, produitCriteria, emplacements);
        cq.where(cb.and(predicates.toArray(new Predicate[0])));
        TypedQuery<Long> q = em.createQuery(cq);
        Long v = q.getSingleResult();
        return v != null ? v : 0;
    }

    private List<Predicate> rechercheProduitPredicate(
            CriteriaBuilder cb, Root<Produit> root, ProduitCriteria produitCriteria) {
        List<Predicate> predicates = new ArrayList<>();

        if (StringUtils.hasLength(produitCriteria.getSearch())) {
            String search = produitCriteria.getSearch().toUpperCase() + "%";
            SetJoin<Produit, FournisseurProduit> fp = root.joinSet(Produit_.FOURNISSEUR_PRODUITS, JoinType.LEFT);
            predicates.add(cb.or(
                    cb.like(cb.upper(fp.get(FournisseurProduit_.codeEan)), search),
                    cb.like(cb.upper(fp.get(FournisseurProduit_.codeCip)), search),
                    cb.like(cb.upper(root.get(Produit_.libelle)), search),
                    cb.like(root.get(Produit_.codeEanLaboratoire), search)));
        }
        if (!ObjectUtils.isEmpty(produitCriteria.getStatus())) {
            predicates.add(cb.equal(root.get(Produit_.status), produitCriteria.getStatus()));
        }
        if (produitCriteria.getStorageId() != null) {
            SetJoin<Produit, StockProduit> st = root.joinSet(Produit_.STOCK_PRODUITS, JoinType.INNER);
            if (produitCriteria.getStorageId() != null) {
                predicates.add(
                        cb.equal(st.get(StockProduit_.storage).get(Storage_.id), produitCriteria.getStorageId()));
            }
        }
        if (produitCriteria.getRayonId() != null) {
            SetJoin<Produit, RayonProduit> st = root.joinSet(Produit_.RAYON_PRODUITS, JoinType.INNER);
            predicates.add(cb.equal(st.get(RayonProduit_.rayon).get(Rayon_.id), produitCriteria.getRayonId()));
        }
        return predicates;
    }

    @Override
    @Transactional(readOnly = true)
    public List<ProduitDTO> productsLiteList(ProduitCriteria produitCriteria, Pageable pageable) {
        Magasin magasin = storageService.getConnectedUserMagasin();
        Storage userStorage = storageService.getDefaultConnectedUserMainStorage();
        CriteriaBuilder cb = em.getCriteriaBuilder();
        CriteriaQuery<Produit> cq = cb.createQuery(Produit.class);
        Root<Produit> root = cq.from(Produit.class);
        cq.select(root).orderBy(cb.asc(root.get(Produit_.libelle)));
        List<Predicate> predicates = produitLitePredicate(cb, cq, root, produitCriteria);
        cq.where(cb.and(predicates.toArray(new Predicate[0])));
        TypedQuery<Produit> q = em.createQuery(cq);
        if (pageable.isPaged()) {
            q.setFirstResult((int) pageable.getOffset());
            q.setMaxResults(pageable.getPageSize());
        }

        return q.getResultList().stream()
                .map(e -> ProduitBuilder.fromProductLiteList(
                        e,
                        e.getStockProduits().stream()
                                .filter(s -> s.getStorage().equals(userStorage))
                                .findFirst()
                                .orElse(null),
                        magasin))
                .toList();
    }

    private List<Predicate> produitLitePredicate(
            CriteriaBuilder cb, CriteriaQuery<?> cq, Root<Produit> root, ProduitCriteria produitCriteria) {
        List<Predicate> predicates = new ArrayList<>();
        if (StringUtils.hasLength(produitCriteria.getSearch())) {
            String search = produitCriteria.getSearch().toUpperCase() + "%";
            // Comme le catalogue : les candidats d'abord, chaque critère par son index
            List<Integer> candidats = listerProduitsLiteParPrefixe(search);
            if (candidats.size() <= MAX_CANDIDATS_RECHERCHE) {
                predicates.add(
                        candidats.isEmpty()
                                ? cb.disjunction()
                                : root.get(Produit_.id).in(candidats));
            } else {
                predicates.add(cb.or(
                        root.get(Produit_.id).in(produitsParCode(cb, cq, search)),
                        cb.like(cb.upper(root.get(Produit_.libelle)), search),
                        cb.like(root.get(Produit_.codeEanLaboratoire), search)));
            }
        }
        if (!ObjectUtils.isEmpty(produitCriteria.getStatus())) {
            predicates.add(cb.equal(root.get(Produit_.status), produitCriteria.getStatus()));
        }
        if (produitCriteria.getStorageId() != null || produitCriteria.getRayonId() != null) {
            // Un stock du produit (dans l'emplacement demandé, s'il l'est) : la jointure d'origine l'exigeait aussi
            // pour le seul filtre par rayon.
            Subquery<Integer> enStock = cq.subquery(Integer.class);
            Root<StockProduit> st = enStock.from(StockProduit.class);
            List<Predicate> stock = new ArrayList<>();
            stock.add(cb.equal(st.get(StockProduit_.produit), root));
            if (produitCriteria.getStorageId() != null) {
                stock.add(cb.equal(st.get(StockProduit_.storage).get(Storage_.id), produitCriteria.getStorageId()));
            }
            enStock.select(st.get(StockProduit_.id)).where(stock.toArray(new Predicate[0]));
            predicates.add(cb.exists(enStock));
            if (produitCriteria.getRayonId() != null) {
                predicates.add(cb.exists(produitDuRayon(cb, cq, root, produitCriteria.getRayonId())));
            }
        }

        if (produitCriteria.getTypeProduit() != null) {
            predicates.add(cb.equal(root.get(Produit_.typeProduit), produitCriteria.getTypeProduit()));
        }
        if (produitCriteria.getTableauId() != null) {
            predicates.add(cb.equal(root.get(Produit_.tableau).get(Tableau_.id), produitCriteria.getTableauId()));
        }
        if (produitCriteria.getTableauNot() != null) {
            predicates.add(cb.or(
                    cb.isNull(root.get(Produit_.tableau).get(Tableau_.id)),
                    cb.notEqual(root.get(Produit_.tableau).get(Tableau_.id), produitCriteria.getTableauNot())));
        }

        if (Objects.nonNull(produitCriteria.getRemisable())) {
            predicates.add(cb.notEqual(root.get(Produit_.codeRemise), CodeRemise.NONE));
        }

        return predicates;
    }

    @Cacheable(cacheNames = "produits", key = "#id")
    public Optional<Produit> findProduitById(Integer id) {
        return produitRepository.findById(id);
    }
}
