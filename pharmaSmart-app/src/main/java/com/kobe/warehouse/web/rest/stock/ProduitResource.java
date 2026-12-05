package com.kobe.warehouse.web.rest.stock;

import com.kobe.warehouse.domain.Produit;
import com.kobe.warehouse.domain.enumeration.CodeAliasSource;
import com.kobe.warehouse.domain.enumeration.CodeRemise;
import com.kobe.warehouse.domain.enumeration.FormatEtiquette;
import com.kobe.warehouse.domain.enumeration.ProduitFlag;
import com.kobe.warehouse.domain.enumeration.ResolutionEtiquette;
import com.kobe.warehouse.domain.enumeration.Status;
import com.kobe.warehouse.repository.ProduitRepository;
import com.kobe.warehouse.security.navaccess.NavAccessExempt;
import com.kobe.warehouse.security.navaccess.RequiresNavAccess;
import com.kobe.warehouse.service.ProductActivityService;
import com.kobe.warehouse.service.dto.ProductActivityDTO;
import com.kobe.warehouse.service.dto.ProductResolveResult;
import com.kobe.warehouse.service.dto.ProduitCodeAliasDTO;
import com.kobe.warehouse.service.dto.ProduitCriteria;
import com.kobe.warehouse.service.dto.ProduitDTO;
import com.kobe.warehouse.service.dto.ProduitIndicateursDTO;
import com.kobe.warehouse.service.dto.SubstitutDTO;
import com.kobe.warehouse.service.dto.VenteMoisDTO;
import com.kobe.warehouse.service.dto.etiquette.FormatEtiquetteDTO;
import com.kobe.warehouse.service.errors.BadRequestAlertException;
import com.kobe.warehouse.service.etiquette.EtiquetteUsageService;
import com.kobe.warehouse.service.stock.EtiquetteLotExportService;
import com.kobe.warehouse.service.stock.ProductCodeResolverService;
import com.kobe.warehouse.service.stock.ProduitIndicateursService;
import com.kobe.warehouse.service.stock.ProduitService;
import com.kobe.warehouse.service.stock.dto.ProduitSearch;
import com.kobe.warehouse.service.stock.impl.EtiquetteExportReportServiceImpl;
import com.kobe.warehouse.web.util.HeaderUtil;
import com.kobe.warehouse.web.util.PaginationUtil;
import com.kobe.warehouse.web.util.ResponseUtil;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

/**
 * REST controller for managing {@link com.kobe.warehouse.domain.Produit}.
 */
@RestController
@RequestMapping("/api")
@RequiresNavAccess("catalogue")
public class ProduitResource {

    /** Réponse retournée après la création d'un produit. */
    public record ProduitCreatedResponse(Long id) {}

    /** Code scanné à mémoriser pour un produit. Son type est déduit de sa forme. */
    public record CodeAliasRequest(@NotBlank String code) {}

    private static final String ENTITY_NAME = "produit";
    private final Logger log = LoggerFactory.getLogger(ProduitResource.class);
    private final ProduitRepository produitRepository;
    private final ProduitService produitService;
    private final ProductActivityService productActivityService;
    private final ProduitIndicateursService produitIndicateursService;
    private final EtiquetteExportReportServiceImpl etiquetteExportReportService;
    private final ProductCodeResolverService productCodeResolverService;
    private final EtiquetteLotExportService etiquetteLotExportService;
    private final EtiquetteUsageService etiquetteUsageService;

    @Value("${pharma-smart.clientApp.name}")
    private String applicationName;

    public ProduitResource(
            ProduitRepository produitRepository,
            ProduitService produitService,
            ProductActivityService productActivityService,
            ProduitIndicateursService produitIndicateursService,
            EtiquetteExportReportServiceImpl etiquetteExportReportService,
            ProductCodeResolverService productCodeResolverService,
            EtiquetteLotExportService etiquetteLotExportService,
            EtiquetteUsageService etiquetteUsageService) {
        this.produitRepository = produitRepository;
        this.produitService = produitService;
        this.productActivityService = productActivityService;
        this.produitIndicateursService = produitIndicateursService;
        this.etiquetteExportReportService = etiquetteExportReportService;
        this.productCodeResolverService = productCodeResolverService;
        this.etiquetteLotExportService = etiquetteLotExportService;
        this.etiquetteUsageService = etiquetteUsageService;
    }

    /**
     * {@code POST /produits} : Create a new produit.
     *
     * @param produitDTO the produit to create.
     * @return the {@link ResponseEntity} with status {@code 201 (Created)} and with body the new
     * produit, or with status {@code 400 (Bad Request)} if the produit has already an ID.
     */
    @PostMapping("/produits")
    public ResponseEntity<ProduitCreatedResponse> createProduit(@Valid @RequestBody ProduitDTO produitDTO) {
        log.debug("REST request to save Produit : {}", produitDTO);
        if (produitDTO.getId() != null) {
            throw new BadRequestAlertException("A new produit cannot already have an ID", ENTITY_NAME, "idexists");
        }

        return ResponseEntity.ok(new ProduitCreatedResponse(produitService.save(produitDTO)));
    }

    /**
     * {@code PUT /produits} : Updates an existing produit.
     *
     * @param produitDTO the produit to update.
     * @return the {@link ResponseEntity} with status {@code 200 (OK)} and with body the updated
     * produit, or with status {@code 400 (Bad Request)} if the produit is not valid, or with status
     * {@code 500 (Internal Server Error)} if the produit couldn't be updated.
     */
    @PutMapping("/produits")
    public ResponseEntity<Void> updateProduit(@Valid @RequestBody ProduitDTO produitDTO) {
        log.debug("REST request to update Produit : {}", produitDTO);
        if (produitDTO.getId() == null) {
            throw new BadRequestAlertException("Invalid id", ENTITY_NAME, "idnull");
        }
        produitService.update(produitDTO);
        return ResponseEntity.ok().build();
    }

    /**
     * {@code GET /produits} : get all the produits.
     *
     * @param pageable the pagination information.
     * @return the {@link ResponseEntity} with status {@code 200 (OK)} and the list of produits in
     * body.
     */
    @GetMapping("/produits")
    @NavAccessExempt("lecture du catalogue, nécessaire à la vente et aux commandes pour tous les rôles")
    public ResponseEntity<List<ProduitDTO>> getAllProduits(
            @RequestParam(required = false, name = "search") String search,
            @RequestParam(required = false, name = "storageId") Integer storageId,
            @RequestParam(required = false, name = "rayonId") Integer rayonId,
            @RequestParam(required = false, name = "deconditionne") Boolean deconditionne,
            @RequestParam(required = false, name = "deconditionnable") Boolean deconditionnable,
            @RequestParam(required = false, name = "status") Status status,
            @RequestParam(required = false, name = "familleId") Integer familleId,
            @RequestParam(required = false, name = "tableauId") Integer tableauId,
            @RequestParam(required = false, name = "tableauNot") Integer tableauNot,
            // Le code de remise circule par sa VALEUR d'affichage — « 1 », « 2 »… — et non par
            // le nom de la constante : c'est ce que porte le DTO côté écran, et le conserver
            // évite au front de connaître le vocabulaire interne de l'énumération.
            @RequestParam(required = false, name = "dciId") Integer dciId,
            @RequestParam(required = false, name = "codeRemise") String codeRemise,
            Pageable pageable) {
        Page<ProduitDTO> page = produitService.findAll(
                new ProduitCriteria()
                        .setSearch(search)
                        .setStatus(status)
                        .setDeconditionnable(deconditionnable)
                        .setDeconditionne(deconditionne)
                        .setFamilleId(familleId)
                        .setTableauId(tableauId)
                        .setTableauNot(tableauNot)
                        .setRayonId(rayonId)
                        .setDciId(dciId)
                        .setCodeRemise(StringUtils.hasText(codeRemise) ? CodeRemise.fromValue(codeRemise) : null)
                        .setStorageId(storageId),
                pageable);
        HttpHeaders headers =
                PaginationUtil.generatePaginationHttpHeaders(ServletUriComponentsBuilder.fromCurrentRequest(), page);
        return ResponseEntity.ok().headers(headers).body(page.getContent());
    }

    /**
     * {@code GET /produits/:id} : get the "id" produit.
     *
     * @param id the id of the produit to retrieve.
     * @return the {@link ResponseEntity} with status {@code 200 (OK)} and with body the produit, or
     * with status {@code 404 (Not Found)}.
     */
    @GetMapping("/produits/{id}")
    @NavAccessExempt("lecture du catalogue, nécessaire à la vente et aux commandes pour tous les rôles")
    public ResponseEntity<ProduitDTO> getProduit(@PathVariable Integer id) {
        log.debug("REST request to get Produit : {}", id);
        Optional<ProduitDTO> produit = produitService.findOne(id);
        return ResponseUtil.wrapOrNotFound(produit);
    }

    /**
     * {@code GET /produits/:id/indicateurs} : indicateurs analytiques du panneau détail.
     * Agrège rotation, CMM, jours de stock, marge et score Pareto pour un produit.
     * Conçu pour le chargement lazy à la sélection d'un produit dans le split panel.
     *
     * @param id identifiant du produit
     * @return indicateurs ou 404 si le produit est inconnu
     */
    @GetMapping("/produits/{id}/indicateurs")
    @NavAccessExempt("lecture du catalogue, nécessaire à la vente et aux commandes pour tous les rôles")
    public ResponseEntity<ProduitIndicateursDTO> getProduitIndicateurs(@PathVariable Integer id) {
        log.debug("REST request to get indicateurs for Produit : {}", id);
        return ResponseUtil.wrapOrNotFound(produitIndicateursService.getIndicateurs(id));
    }

    /**
     * {@code GET /produits/:id/ventes-mensuelles} : historique mensuel des ventes.
     * Retourne les N derniers mois pour le sparkline Chart.js de l'onglet Historique.
     *
     * @param id     identifiant du produit
     * @param nbMois nombre de mois à retourner (défaut : 12)
     * @return liste triée par mois croissant
     */
    @GetMapping("/produits/{id}/ventes-mensuelles")
    @NavAccessExempt("lecture du catalogue, nécessaire à la vente et aux commandes pour tous les rôles")
    public ResponseEntity<List<VenteMoisDTO>> getVentesMensuelles(
            @PathVariable Integer id, @RequestParam(required = false, defaultValue = "12") int nbMois) {
        log.debug("REST request to get ventes-mensuelles for Produit : {}, nbMois={}", id, nbMois);
        return ResponseEntity.ok(produitIndicateursService.getVentesMensuelles(id, nbMois));
    }

    /**
     * {@code DELETE /produits/:id} : delete the "id" produit.
     *
     * @param id the id of the produit to delete.
     * @return the {@link ResponseEntity} with status {@code 204 (NO_CONTENT)}.
     */
    @PatchMapping("/produits/{id}/status")
    public ResponseEntity<Void> changeStatus(@PathVariable Integer id, @RequestParam Status status) {
        log.debug("REST request to change status of Produit {} to {}", id, status);
        produitService.changeStatus(id, status);
        return ResponseEntity.ok().build();
    }

    @PatchMapping("/produits/{id}/gestion-lot")
    public ResponseEntity<Void> toggleGestionLot(@PathVariable Integer id, @RequestParam boolean active) {
        log.debug("REST request to toggle gestion_lot for Produit {} → {}", id, active);
        produitService.toggleGestionLot(id, active);
        return ResponseEntity.noContent().build();
    }

    @PatchMapping("/produits/{id}/flags")
    public ResponseEntity<Void> toggleFlag(
            @PathVariable Integer id, @RequestParam ProduitFlag flag, @RequestParam boolean value) {
        log.debug("REST request to toggle flag {} for Produit {} → {}", flag, id, value);
        produitService.toggleFlag(id, flag, value);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/produits/{id}")
    public ResponseEntity<Void> deleteProduit(@PathVariable Integer id) {
        log.debug("REST request to delete Produit : {}", id);
        produitService.deleteProduit(id);
        return ResponseEntity.noContent()
                .headers(HeaderUtil.createEntityDeletionAlert(applicationName, true, ENTITY_NAME, id.toString()))
                .build();
    }

    @PutMapping("/produits/detail")
    public ResponseEntity<Void> updateDetail(@Valid @RequestBody ProduitDTO produitDTO) {
        log.debug("REST request to update Produit : {}", produitDTO);
        if (produitDTO.getId() == null) {
            throw new BadRequestAlertException("Invalid id", ENTITY_NAME, "idnull");
        }
        produitService.updateDetail(produitDTO);
        return ResponseEntity.ok().build();
    }

    @GetMapping("/produits/lite")
    @NavAccessExempt("lecture du catalogue, nécessaire à la vente et aux commandes pour tous les rôles")
    public ResponseEntity<List<ProduitDTO>> getAllLite(
            @RequestParam(required = false, name = "search") String search,
            @RequestParam(required = false, name = "storageId") Integer storageId,
            @RequestParam(required = false, name = "rayonId") Integer rayonId,
            @RequestParam(required = false, name = "deconditionne") Boolean deconditionne,
            @RequestParam(required = false, name = "deconditionnable") Boolean deconditionnable,
            @RequestParam(required = false, name = "status") Status status,
            @RequestParam(required = false, name = "familleId") Integer familleId,
            @RequestParam(required = false, name = "tableauId") Integer tableauId,
            @RequestParam(required = false, name = "tableauNot") Integer tableauNot,
            @RequestParam(required = false, name = "remisable") Boolean remisable,
            Pageable pageable) {
        return ResponseEntity.ok()
                .body(produitService.productsLiteList(
                        new ProduitCriteria()
                                .setSearch(search)
                                .setStatus(status)
                                .setDeconditionnable(deconditionnable)
                                .setDeconditionne(deconditionne)
                                .setFamilleId(familleId)
                                .setTableauId(tableauId)
                                .setTableauNot(tableauNot)
                                .setRayonId(rayonId)
                                .setStorageId(storageId)
                                .setRemisable(remisable),
                        pageable));
    }

    /** Lecture d'un code-barres par l'application de vente Android : sans prix d'achat, comme tout le comptoir. */
    @GetMapping("/produits/code/{code}")
    @NavAccessExempt("lecture du catalogue, nécessaire à la vente et aux commandes pour tous les rôles")
    public ResponseEntity<List<ProduitSearch>> findByCode(@PathVariable("code") String code) {

        return ResponseEntity.ok()
                .body(sansPrixAchat(produitService.searchProducts(code, null, Pageable.ofSize(1)), false));
    }

    /**
     * Recherche produit, partagée par la vente et les achats.
     *
     * @param prixAchat {@code false} au comptoir : le prix d'achat des fournisseurs n'est alors pas renvoyé. Il vaut
     *     {@code true} par défaut parce que les écrans d'achat (bon d'entrée, promotions, suggestions) en ont besoin.
     *     Ce n'est pas un contrôle d'accès : il évite d'envoyer le prix à chaque recherche du poste de caisse.
     */
    @GetMapping("/produits/search")
    @NavAccessExempt("lecture du catalogue, nécessaire à la vente et aux commandes pour tous les rôles")
    public ResponseEntity<List<ProduitSearch>> search(
            @RequestParam(name = "search") String search,
            @RequestParam(required = false, name = "magasinId") Integer magasinId,
            @RequestParam(name = "prixAchat", defaultValue = "true") boolean prixAchat,
            Pageable pageable) {

        return ResponseEntity.ok()
                .body(sansPrixAchat(produitService.searchProducts(search, magasinId, pageable), prixAchat));
    }

    /**
     * Les produits désignés par leur identifiant, sous la forme de la recherche ({@link #search}), sans prix
     * d'achat. Pour un écran qui connaît déjà le produit (la fiche client qui re-délivre) : le retrouver par son
     * libellé dépend de la recherche texte, et un libellé accentué ou ambigu peut ne pas le ramener.
     */
    @GetMapping("/produits/search-by-ids")
    @NavAccessExempt("lecture du catalogue, nécessaire à la vente et aux commandes pour tous les rôles")
    public ResponseEntity<List<ProduitSearch>> searchByIds(
            @RequestParam(name = "ids") List<Integer> ids,
            @RequestParam(required = false, name = "magasinId") Integer magasinId) {
        return ResponseEntity.ok().body(sansPrixAchat(produitService.findSearchByIds(ids, magasinId), false));
    }

    @GetMapping("/produits/activity")
    @NavAccessExempt("lecture du catalogue, nécessaire à la vente et aux commandes pour tous les rôles")
    public ResponseEntity<List<ProductActivityDTO>> getProduitActivity(
            @RequestParam(name = "produitId") Long produitId,
            @RequestParam(name = "fromDate") LocalDate fromDate,
            @RequestParam(name = "toDate") LocalDate toDate) {
        return ResponseEntity.ok().body(this.productActivityService.getProductActivity(produitId, fromDate, toDate));
    }

    @GetMapping("/produits/search-by-storage")
    @NavAccessExempt("lecture du catalogue, nécessaire à la vente et aux commandes pour tous les rôles")
    public ResponseEntity<List<ProduitSearch>> searchByStorage(
            @RequestParam(name = "search") String search,
            @RequestParam(name = "storageId") Integer storageId,
            @RequestParam(name = "prixAchat", defaultValue = "true") boolean prixAchat,
            Pageable pageable) {
        return ResponseEntity.ok()
                .body(sansPrixAchat(produitService.searchProductsByStorage(storageId, search, pageable), prixAchat));
    }

    private static List<ProduitSearch> sansPrixAchat(List<ProduitSearch> produits, boolean prixAchat) {
        return prixAchat
                ? produits
                : produits.stream().map(ProduitSearch::sansPrixAchat).toList();
    }

    @GetMapping("/produits/{id}/generiques")
    @NavAccessExempt("lecture du catalogue, nécessaire à la vente et aux commandes pour tous les rôles")
    public ResponseEntity<List<SubstitutDTO>> getGeneriques(@PathVariable Integer id) {
        return ResponseEntity.ok().body(produitService.findGeneriques(id));
    }

    @GetMapping("/produits/{id}/etiquettes")
    @NavAccessExempt("lecture du catalogue, nécessaire à la vente et aux commandes pour tous les rôles")
    public ResponseEntity<byte[]> getEtiquettes(
            @PathVariable Integer id,
            @RequestParam(defaultValue = "1") int qty,
            @RequestParam(defaultValue = "1") int startAt,
            @RequestParam(required = false) FormatEtiquette format) {
        var produit = produitRepository
                .findById(id)
                .orElseThrow(() -> new BadRequestAlertException("Produit introuvable", ENTITY_NAME, "idnotfound"));
        byte[] pdf = etiquetteExportReportService.exportForProduit(produit, qty, startAt, formatOuDefaut(format));
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_PDF);
        headers.setContentDispositionFormData("attachment", "etiquettes-" + id + ".pdf");
        return ResponseEntity.ok().headers(headers).body(pdf);
    }

    /**
     * {@code GET /produits/{id}/lots/{lotId}/etiquettes} : second type d'étiquette, portant le lot,
     * la péremption et un GS1 DataMatrix. L'étiquette standard reste sur {@code /etiquettes}.
     */
    @GetMapping("/produits/{id}/lots/{lotId}/etiquettes")
    @NavAccessExempt("impression d'étiquettes, comme l'étiquette standard du catalogue")
    public ResponseEntity<byte[]> getEtiquettesLot(
            @PathVariable Integer id,
            @PathVariable Integer lotId,
            @RequestParam(defaultValue = "1") int qty,
            @RequestParam(defaultValue = "1") int startAt,
            @RequestParam(required = false) FormatEtiquette format) {
        byte[] pdf = etiquetteLotExportService.exporterPourLot(lotId, qty, startAt, formatOuDefaut(format));
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_PDF);
        headers.setContentDispositionFormData("attachment", "etiquettes-lot-" + id + "-" + lotId + ".pdf");
        return ResponseEntity.ok().headers(headers).body(pdf);
    }

    /**
     * {@code GET /produits/{id}/etiquettes/reglette} : réglette de gondole — le prix en gros, le
     * code en petit, pas de lot. Elle se colle sur l'étagère, pas sur la boîte.
     */
    @GetMapping("/produits/{id}/etiquettes/reglette")
    @NavAccessExempt("impression d'étiquettes, comme l'étiquette standard du catalogue")
    public ResponseEntity<byte[]> getReglette(
            @PathVariable Integer id,
            @RequestParam(defaultValue = "1") int qty,
            @RequestParam(defaultValue = "1") int startAt,
            @RequestParam(required = false) FormatEtiquette format) {
        byte[] pdf = etiquetteUsageService.imprimerReglette(chargerProduit(id), qty, startAt, formatOuDefaut(format));
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_PDF);
        headers.setContentDispositionFormData("attachment", "reglettes-" + id + ".pdf");
        return ResponseEntity.ok().headers(headers).body(pdf);
    }

    /** La même réglette, en ZPL. */
    @GetMapping(value = "/produits/{id}/etiquettes/reglette/zpl", produces = MediaType.TEXT_PLAIN_VALUE)
    @NavAccessExempt("impression d'étiquettes, comme l'étiquette standard du catalogue")
    public ResponseEntity<String> getRegletteZpl(
            @PathVariable Integer id,
            @RequestParam(defaultValue = "1") int qty,
            @RequestParam(required = false) FormatEtiquette format,
            @RequestParam(required = false) ResolutionEtiquette resolution) {
        return ResponseEntity.ok()
                .body(etiquetteUsageService.genererZplReglette(
                        chargerProduit(id), qty, formatOuDefaut(format), resolutionOuDefaut(resolution)));
    }

    /**
     * {@code GET /produits/{id}/etiquettes/zpl} : la même étiquette, en ZPL, pour une imprimante à
     * rouleau sans pilote exploitable. Le poste envoie le flux tel quel à l'imprimante.
     */
    @GetMapping(value = "/produits/{id}/etiquettes/zpl", produces = MediaType.TEXT_PLAIN_VALUE)
    @NavAccessExempt("impression d'étiquettes, comme l'étiquette standard du catalogue")
    public ResponseEntity<String> getEtiquettesZpl(
            @PathVariable Integer id,
            @RequestParam(defaultValue = "1") int qty,
            @RequestParam(required = false) FormatEtiquette format,
            @RequestParam(required = false) ResolutionEtiquette resolution) {
        var produit = produitRepository
                .findById(id)
                .orElseThrow(() -> new BadRequestAlertException("Produit introuvable", ENTITY_NAME, "idnotfound"));
        return ResponseEntity.ok()
                .body(etiquetteExportReportService.genererZplPourProduit(
                        produit, qty, formatOuDefaut(format), resolutionOuDefaut(resolution)));
    }

    /** Étiquette « lot » en ZPL : le GS1 DataMatrix est tracé par l'imprimante, pas par nous. */
    @GetMapping(value = "/produits/{id}/lots/{lotId}/etiquettes/zpl", produces = MediaType.TEXT_PLAIN_VALUE)
    @NavAccessExempt("impression d'étiquettes, comme l'étiquette standard du catalogue")
    public ResponseEntity<String> getEtiquettesLotZpl(
            @PathVariable Integer id,
            @PathVariable Integer lotId,
            @RequestParam(defaultValue = "1") int qty,
            @RequestParam(required = false) FormatEtiquette format,
            @RequestParam(required = false) ResolutionEtiquette resolution) {
        return ResponseEntity.ok()
                .body(etiquetteLotExportService.genererZplPourLot(
                        lotId, qty, formatOuDefaut(format), resolutionOuDefaut(resolution)));
    }

    /**
     * {@code GET /produits/{id}/codes-alias} : codes alternatifs d'un produit.
     */
    @GetMapping("/produits/{id}/codes-alias")
    @NavAccessExempt("lecture du catalogue, nécessaire à la réception et à la vente pour tous les rôles")
    public ResponseEntity<List<ProduitCodeAliasDTO>> getCodesAlias(@PathVariable Integer id) {
        return ResponseEntity.ok().body(productCodeResolverService.listerAlias(id));
    }

    /**
     * {@code POST /produits/{id}/codes-alias} : mémorise un code scanné pour ce produit, afin que
     * les scans suivants le résolvent sans intervention.
     *
     * <p>Le type du code est déduit de sa forme : il n'est pas demandé à l'utilisateur.
     */
    @PostMapping("/produits/{id}/codes-alias")
    public ResponseEntity<ProduitCodeAliasDTO> createCodeAlias(
            @PathVariable Integer id, @Valid @RequestBody CodeAliasRequest request) {
        if (!produitRepository.existsById(id)) {
            throw new BadRequestAlertException("Produit introuvable", ENTITY_NAME, "idnotfound");
        }
        ProduitCodeAliasDTO alias = productCodeResolverService.enregistrerAlias(
                id, request.code(), productCodeResolverService.deduireType(request.code()), CodeAliasSource.MANUAL);
        return ResponseEntity.status(HttpStatus.CREATED).body(alias);
    }

    /**
     * {@code DELETE /produits/codes-alias/{aliasId}} : retire un code alternatif erroné.
     */
    @DeleteMapping("/produits/codes-alias/{aliasId}")
    public ResponseEntity<Void> deleteCodeAlias(@PathVariable Integer aliasId) {
        productCodeResolverService.supprimerAlias(aliasId);
        return ResponseEntity.noContent().build();
    }

    /**
     * {@code GET /etiquettes/formats} : catalogue des formats de planche.
     *
     * <p>Le front lit la liste au lieu de l'embarquer : un format ajouté ici apparaît dans les
     * modales d'impression sans redéploiement du bundle, et la case de départ s'y borne seule.
     */
    @GetMapping("/etiquettes/formats")
    @NavAccessExempt("catalogue de formats d'étiquette, sans donnée métier")
    public ResponseEntity<List<FormatEtiquetteDTO>> listerFormatsEtiquette() {
        List<FormatEtiquetteDTO> formats = new java.util.ArrayList<>();
        for (FormatEtiquette format : FormatEtiquette.values()) {
            formats.add(FormatEtiquetteDTO.depuis(format));
        }
        return ResponseEntity.ok().body(formats);
    }

    private Produit chargerProduit(Integer id) {
        return produitRepository
                .findById(id)
                .orElseThrow(() -> new BadRequestAlertException("Produit introuvable", ENTITY_NAME, "idnotfound"));
    }

    /** 203 dpi tant que l'appelant ne dit rien : la résolution des rouleaux d'entrée de gamme. */
    private ResolutionEtiquette resolutionOuDefaut(ResolutionEtiquette resolution) {
        return resolution == null ? ResolutionEtiquette.parDefaut() : resolution;
    }

    /** Un format absent de la requête vaut le format par défaut, pour ne rien casser des appels en place. */
    private FormatEtiquette formatOuDefaut(FormatEtiquette format) {
        return format == null ? FormatEtiquette.parDefaut() : format;
    }

    /**
     * {@code GET /produits/resoudre-code} : produits portant ce code, codes alternatifs compris.
     *
     * <p>Alimente l'écran de résolution manuelle d'un scan : une liste vide impose la recherche
     * textuelle, plusieurs résultats imposent un choix.
     */
    @GetMapping("/produits/resoudre-code")
    @NavAccessExempt("lecture du catalogue, nécessaire à la réception et à la vente pour tous les rôles")
    public ResponseEntity<List<ProductResolveResult>> resoudreCode(@RequestParam(name = "code") String code) {
        return ResponseEntity.ok().body(productCodeResolverService.resoudreCode(code));
    }
}
