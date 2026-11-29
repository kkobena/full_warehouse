package com.kobe.warehouse.service.stock.impl;

import static java.util.Objects.nonNull;

import com.kobe.warehouse.domain.Commande;
import com.kobe.warehouse.domain.CommandeId;
import com.kobe.warehouse.domain.FournisseurProduit;
import com.kobe.warehouse.domain.FournisseurProduitPriceHistory;
import com.kobe.warehouse.domain.Lot;
import com.kobe.warehouse.domain.LotReception;
import com.kobe.warehouse.domain.OrderLine;
import com.kobe.warehouse.domain.OrderLineId;
import com.kobe.warehouse.domain.Produit;
import com.kobe.warehouse.domain.StockProduit;
import com.kobe.warehouse.domain.Storage;
import com.kobe.warehouse.domain.Tva;
import com.kobe.warehouse.domain.enumeration.OrderStatut;
import com.kobe.warehouse.domain.enumeration.PutawayMode;
import com.kobe.warehouse.domain.enumeration.StatutLot;
import com.kobe.warehouse.domain.enumeration.TransactionType;
import com.kobe.warehouse.repository.CommandeRepository;
import com.kobe.warehouse.repository.FournisseurProduitPriceHistoryRepository;
import com.kobe.warehouse.repository.FournisseurRepository;
import com.kobe.warehouse.repository.LotReceptionRepository;
import com.kobe.warehouse.repository.LotRepository;
import com.kobe.warehouse.repository.OrderLineRepository;
import com.kobe.warehouse.service.FournisseurProduitService;
import com.kobe.warehouse.service.LogsService;
import com.kobe.warehouse.service.OrderLineService;
import com.kobe.warehouse.service.ReferenceService;
import com.kobe.warehouse.service.StorageService;
import com.kobe.warehouse.service.dto.CommandeModel;
import com.kobe.warehouse.service.dto.CommandeResponseDTO;
import com.kobe.warehouse.service.dto.DataMatrixHintDTO;
import com.kobe.warehouse.service.dto.DataMatrixInfo;
import com.kobe.warehouse.service.dto.DeliveryReceiptItemLiteDTO;
import com.kobe.warehouse.service.dto.DeliveryReceiptLiteDTO;
import com.kobe.warehouse.service.dto.LotDTO;
import com.kobe.warehouse.service.dto.OrderItem;
import com.kobe.warehouse.service.dto.OrderLineDTO;
import com.kobe.warehouse.service.dto.PriceHistoryDTO;
import com.kobe.warehouse.service.dto.PutawayPreviewItemDTO;
import com.kobe.warehouse.service.dto.ReceptionScanResultDTO;
import com.kobe.warehouse.service.dto.StockEntryResultDTO;
import com.kobe.warehouse.service.dto.UploadDeleiveryReceiptDTO;
import com.kobe.warehouse.service.errors.GenericError;
import com.kobe.warehouse.service.id_generator.CommandeIdGeneratorService;
import com.kobe.warehouse.service.id_generator.OrderLineIdGeneratorService;
import com.kobe.warehouse.service.mvt_produit.service.InventoryTransactionService;
import com.kobe.warehouse.service.reassort.SuggestionReassortService;
import com.kobe.warehouse.service.rupture.service.RuptureService;
import com.kobe.warehouse.service.sale.AvoirClientDocumentService;
import com.kobe.warehouse.service.settings.AppConfigurationService;
import com.kobe.warehouse.service.stock.DataMatrixParserService;
import com.kobe.warehouse.service.stock.DataMatrixParserService.BarcodeType;
import com.kobe.warehouse.service.stock.ImportationEchoueService;
import com.kobe.warehouse.service.stock.LotStockLocationService;
import com.kobe.warehouse.service.stock.ProductCodeResolverService;
import com.kobe.warehouse.service.stock.ProduitService;
import com.kobe.warehouse.service.stock.StockEntryService;
import com.kobe.warehouse.service.stock.csv.CsvImportStrategy;
import com.kobe.warehouse.service.stock.csv.ParsedCsvRecord;
import com.kobe.warehouse.service.utils.FileUtil;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.Reader;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.function.Predicate;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.apache.commons.csv.CSVFormat;
import org.apache.commons.csv.CSVParser;
import org.apache.commons.csv.CSVRecord;
import org.apache.commons.lang3.BooleanUtils;
import org.apache.commons.lang3.StringUtils;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.CollectionUtils;
import org.springframework.web.multipart.MultipartFile;

@Service
@Transactional
public class StockEntryServiceImpl implements StockEntryService {

    private final Logger log = LoggerFactory.getLogger(StockEntryServiceImpl.class);
    private final CommandeRepository commandeRepository;

    private final ProduitService produitService;
    private final ReferenceService referenceService;
    private final StorageService storageService;
    private final FournisseurProduitService fournisseurProduitService;
    private final LogsService logsService;

    private final FournisseurRepository fournisseurRepository;
    private final OrderLineService orderLineService;
    private final CommandeIdGeneratorService commandeIdGeneratorService;
    private final OrderLineIdGeneratorService orderLineIdGeneratorService;

    private final ImportationEchoueService importationEchoueService;
    private final InventoryTransactionService inventoryTransactionService;
    private final LotRepository lotRepository;
    private final LotReceptionRepository lotReceptionRepository;
    private final AppConfigurationService appConfigurationService;

    private final FournisseurProduitPriceHistoryRepository priceHistoryRepository;
    private final OrderLineRepository orderLineRepository;
    private final LotStockLocationService lotStockLocationService;
    private final SuggestionReassortService suggestionReassortService;
    private final RuptureService ruptureService;
    private final DataMatrixParserService dataMatrixParserService;
    private final ProductCodeResolverService productCodeResolverService;
    private final AvoirClientDocumentService avoirClientDocumentService;

    private final Predicate<OrderLine> canEntreeStockIsAuthorize2 = orderLine -> {
        if (!BooleanUtils.isTrue(orderLine.getUpdated())) {
            return true;
        }
        // updated=true : quantityReceived doit être renseignée et >= 0 (partiel autorisé)
        return nonNull(orderLine.getQuantityReceived()) && orderLine.getQuantityReceived() >= 0;
    };

    private final Predicate<OrderLine> lotPredicate = orderLine -> {
        List<Lot> lots = orderLine.getLots();
        return !CollectionUtils.isEmpty(lots)
                && lots.stream().map(Lot::getExpiryDate).allMatch(Objects::nonNull)
                && lots.stream().mapToInt(Lot::getQuantity).sum() >= orderLine.getQuantityReceived();
    };

    private final Predicate<OrderLine> cipNotSet = orderLine -> org.springframework.util.StringUtils.hasLength(
            orderLine.getFournisseurProduit().getCodeCip());

    public StockEntryServiceImpl(
            CommandeRepository commandeRepository,
            ProduitService produitService,
            ReferenceService referenceService,
            StorageService storageService,
            FournisseurProduitService fournisseurProduitService,
            LogsService logsService,
            FournisseurRepository fournisseurRepository,
            OrderLineService orderLineService,
            CommandeIdGeneratorService commandeIdGeneratorService,
            OrderLineIdGeneratorService orderLineIdGeneratorService,
            ImportationEchoueService importationEchoueService,
            InventoryTransactionService inventoryTransactionService,
            LotRepository lotRepository,
            LotReceptionRepository lotReceptionRepository,
            AppConfigurationService appConfigurationService,
            FournisseurProduitPriceHistoryRepository priceHistoryRepository,
            OrderLineRepository orderLineRepository,
            LotStockLocationService lotStockLocationService,
            SuggestionReassortService suggestionReassortService,
            RuptureService ruptureService,
            DataMatrixParserService dataMatrixParserService,
            ProductCodeResolverService productCodeResolverService,
            AvoirClientDocumentService avoirClientDocumentService) {
        this.commandeRepository = commandeRepository;
        this.produitService = produitService;
        this.referenceService = referenceService;
        this.storageService = storageService;
        this.fournisseurProduitService = fournisseurProduitService;
        this.logsService = logsService;
        this.fournisseurRepository = fournisseurRepository;
        this.orderLineService = orderLineService;
        this.commandeIdGeneratorService = commandeIdGeneratorService;
        this.orderLineIdGeneratorService = orderLineIdGeneratorService;
        this.importationEchoueService = importationEchoueService;
        this.inventoryTransactionService = inventoryTransactionService;
        this.lotRepository = lotRepository;
        this.lotReceptionRepository = lotReceptionRepository;
        this.appConfigurationService = appConfigurationService;
        this.priceHistoryRepository = priceHistoryRepository;
        this.orderLineRepository = orderLineRepository;
        this.lotStockLocationService = lotStockLocationService;
        this.suggestionReassortService = suggestionReassortService;
        this.ruptureService = ruptureService;
        this.dataMatrixParserService = dataMatrixParserService;
        this.productCodeResolverService = productCodeResolverService;
        this.avoirClientDocumentService = avoirClientDocumentService;
    }

    @Override
    public StockEntryResultDTO finalizeSaisieEntreeStock(DeliveryReceiptLiteDTO deliveryReceiptLite) {
        return finalizeSaisie(deliveryReceiptLite);
    }

    @Override
    @Transactional(readOnly = true)
    public List<OrderLineDTO> findLignesAvecEcartPrix(Integer commandeId, LocalDate orderDate) {
        int seuil = appConfigurationService.getSeuilVariationPrix();
        return orderLineRepository.findAllByCommandeIdAndCommandeOrderDate(commandeId, orderDate).stream()
                .filter(line -> {
                    int orderCost = line.getOrderCostAmount();
                    int currentCost = line.getFournisseurProduit().getPrixAchat();
                    if (orderCost == 0 || currentCost == orderCost) return false;
                    double variation = Math.abs((double) (currentCost - orderCost) / orderCost) * 100;
                    return variation > seuil;
                })
                .map(line -> new OrderLineDTO(line)
                        .setOrderCostAmount(line.getOrderCostAmount())
                        .setCostAmount(line.getFournisseurProduit().getPrixAchat()))
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<PriceHistoryDTO> getPriceHistory(Integer fournisseurProduitId) {
        return priceHistoryRepository.findByFournisseurProduitIdOrderByChangedAtDesc(fournisseurProduitId).stream()
                .limit(24)
                .map(h -> new PriceHistoryDTO(
                        h.getId(),
                        h.getOldPrixAchat(),
                        h.getNewPrixAchat(),
                        h.getOldPrixUni(),
                        h.getNewPrixUni(),
                        h.getChangedAt(),
                        h.getReceiptReference(),
                        h.getChangedBy() != null ? h.getChangedBy().getLogin() : null))
                .toList();
    }

    private Commande getReferenceById(CommandeId id) {
        return commandeRepository.getReferenceById(id);
    }

    private StockEntryResultDTO finalizeSaisie(DeliveryReceiptLiteDTO deliveryReceiptLite) {
        Commande deliveryReceipt = getReferenceById(deliveryReceiptLite.getCommandeId());
        if (deliveryReceipt.getOrderStatus() == OrderStatut.CLOSED) {
            throw new GenericError(
                    String.format(
                            "Le bon de livraison %s est déjà finalisé. Impossible de le finaliser à nouveau.",
                            deliveryReceipt.getReceiptReference()),
                    "bonDejaFinalise");
        }
        LocalDate receiptDate = deliveryReceipt.getReceiptDate();
        final boolean lotActif = appConfigurationService.useLot().orElse(false);
        final boolean conformeSansLot = BooleanUtils.isTrue(deliveryReceiptLite.getConformeSansLot());
        final LocalDate minAcceptableDate =
                LocalDate.now().plusDays(appConfigurationService.getReceptionMinExpiryDays());

        deliveryReceipt.getOrderLines().forEach(orderLine -> {
            orderLine.setReceiptDate(receiptDate.atStartOfDay());
            if (conformeSansLot && !BooleanUtils.isTrue(orderLine.getUpdated())) {
                orderLine.setQuantityReceived(orderLine.getQuantityRequested());
                orderLine.setUpdated(true);
            }
            FournisseurProduit fournisseurProduit = orderLine.getFournisseurProduit();
            Produit produit = fournisseurProduit.getProduit();
            int oldPrixAchat = fournisseurProduit.getPrixAchat();
            if (!cipNotSet.test(orderLine)) {
                throw new GenericError(
                        String.format(
                                "%s [%s %s ]",
                                "Code cip non renseigné pour ce produit ",
                                produit.getLibelle(),
                                Optional.ofNullable(fournisseurProduit.getCodeCip())
                                        .orElse("")),
                        "codeCipManquant");
            }
            if (!canEntreeStockIsAuthorize2.test(orderLine)) {
                throw new GenericError(
                        String.format(
                                "%s produit [%s %s]",
                                "La reception de certains produits n'a pas ete faite. Veuillez verifier la saisie produit ",
                                produit.getLibelle(),
                                fournisseurProduit.getCodeCip()),
                        "commandeManquante");
            }

            boolean produitNecessiteLot = BooleanUtils.isTrue(produit.getGestionLot());
            if (lotActif && produitNecessiteLot && !lotPredicate.test(orderLine)) {
                throw new GenericError(
                        String.format(
                                "%s [%s %s ]",
                                "Tous les lots ne sont renseignés pour la ligne ",
                                produit.getLibelle(),
                                fournisseurProduit.getCodeCip()),
                        "lotManquant");
            }
            if (!isLotMinExpiryValid(orderLine, minAcceptableDate)) {
                throw new GenericError(
                        String.format(
                                "Un ou plusieurs lots du produit [%s %s] ont une date de péremption inférieure au seuil minimum de %d jours",
                                produit.getLibelle(),
                                fournisseurProduit.getCodeCip(),
                                appConfigurationService.getReceptionMinExpiryDays()),
                        "lotExpirationTropProche");
            }
            mergeLots(orderLine, receiptDate);
            updateFournisseurProduit(orderLine, fournisseurProduit, produit);
            saveItem(orderLine);

            StockProduit stockProduit =
                    produitService.updateTotalStock(produit, orderLine.getQuantityReceived(), orderLine.getFreeQty());
            int quantiteFinal = getTotalStockQuantity(stockProduit);
            if (quantiteFinal > 0) {
                produit.setPrixMnp(produitService.calculPrixMoyenPondereReception(
                        orderLine.getInitStock(), oldPrixAchat, quantiteFinal, orderLine.getOrderCostAmount()));
                ruptureService.markProductAsBackInStock(produit);
            }

            produit.setUpdatedAt(LocalDateTime.now());
            produitService.update(produit);
            // Si le produit rentre en stock, on marque ses ruptures ouvertes comme résolues

        });
        logsService.create(
                TransactionType.ENTREE_STOCK,
                "order.entry",
                new Object[] {deliveryReceipt.getReceiptReference()},
                Objects.requireNonNull(deliveryReceipt.getId()).getId().toString());
        deliveryReceipt.setOrderStatus(OrderStatut.CLOSED);
        deliveryReceipt.setUpdatedAt(LocalDateTime.now());
        deliveryReceipt = this.commandeRepository.save(deliveryReceipt);

        applyPutawayPolicy(deliveryReceipt, deliveryReceiptLite);
        inventoryTransactionService.saveAll(deliveryReceipt.getOrderLines());
        avoirClientDocumentService.linkCommandeToAvoirs(deliveryReceipt);
        return new StockEntryResultDTO(deliveryReceipt.getId(), List.of());
    }

    private void cloneOrderLine(OrderLine orderLine, Commande commande) {
        OrderLine cloned = new OrderLine();
        cloned.setId(orderLineIdGeneratorService.getNextIdAsInt());
        cloned.setOrderDate(LocalDate.now());
        cloned.setCreatedAt(LocalDateTime.now());
        cloned.setUpdatedAt(cloned.getCreatedAt());
        cloned.setFournisseurProduit(orderLine.getFournisseurProduit());
        cloned.setQuantityRequested(orderLine.getQuantityRequested());
        cloned.setQuantityReceived(orderLine.getQuantityReceived());
        cloned.setOrderCostAmount(orderLine.getOrderCostAmount());
        cloned.setOrderUnitPrice(orderLine.getOrderUnitPrice());
        cloned.setFreeQty(orderLine.getFreeQty());
        cloned.setCommande(commande);
        cloned.setInitStock(orderLine.getInitStock());
        cloned.setFinalStock(orderLine.getFinalStock());
        cloned.setTva(orderLine.getTva());
        cloned.setTaxAmount(orderLine.getTaxAmount());
        orderLine.getLots().forEach(lot -> cloneLot(lot, cloned));
        commande.getOrderLines().add(cloned);
    }

    private void cloneLot(Lot lot, OrderLine orderLine) {
        Lot cloned = new Lot();
        cloned.setCreatedDate(LocalDateTime.now());
        cloned.setUpdated(cloned.getCreatedDate());
        cloned.setNumLot(lot.getNumLot());
        cloned.setQuantity(lot.getQuantity());
        cloned.setFreeQty(lot.getFreeQty());
        cloned.setManufacturingDate(lot.getManufacturingDate());
        cloned.setExpiryDate(lot.getExpiryDate());
        cloned.setPrixAchat(lot.getPrixAchat());
        cloned.setPrixUnit(lot.getPrixUnit());
        cloned.setStatut(lot.getStatut());
        cloned.setProduit(lot.getProduit());
        cloned.setCurrentQuantity(lot.getCurrentQuantity());
        cloned.setOrderLine(orderLine);
        orderLine.getLots().add(cloned);
    }

    @Override
    public DeliveryReceiptLiteDTO createBon(DeliveryReceiptLiteDTO deliveryReceiptLite) {
        Commande commande = getReferenceById(deliveryReceiptLite.getCommandeId());
        commande.setUpdatedAt(LocalDateTime.now());
        commande.setUser(storageService.getUser());
        commande.orderStatus(OrderStatut.RECEIVED);
        commande.setReceiptReference(deliveryReceiptLite.getReceiptReference());

        buildDeliveryReceipt(deliveryReceiptLite, commande);
        List<OrderLine> orderLines = commande.getOrderLines();

        this.orderLineService.saveAll(orderLines);
        return fromEntity(commandeRepository.saveAndFlush(commande));
    }

    @Override
    public DeliveryReceiptLiteDTO updateBon(DeliveryReceiptLiteDTO deliveryReceiptLite) {
        Commande commande = getReferenceById(deliveryReceiptLite.getCommandeId());
        return fromEntity(commandeRepository.save(buildDeliveryReceipt(deliveryReceiptLite, commande)));
    }

    @Override
    public CommandeResponseDTO importNewBon(
            UploadDeleiveryReceiptDTO uploadDeleiveryReceipt, MultipartFile multipartFile) throws IOException {
        String extension = FileUtil.getFileExtension(multipartFile.getOriginalFilename());

        Commande commande = importNewBon(uploadDeleiveryReceipt);
        CommandeResponseDTO commandeResponse = switch (extension) {
            case FileUtil.CSV -> uploadCSVFormat(commande, uploadDeleiveryReceipt.getModel(), multipartFile);
            case FileUtil.TXT -> uploadTXTFormat(commande, multipartFile);
            default ->
                throw new GenericError(
                        String.format(
                                "Le modèle ===> %s d'importation de commande n'est pas pris en charche",
                                uploadDeleiveryReceipt.getModel().name()),
                        "modelimportation");
        };
        saveLignesBonEchouees(
                commandeResponse, Objects.requireNonNull(commande.getId()).getId());
        return commandeResponse;
    }

    @Override
    public void updateQuantityUG(DeliveryReceiptItemLiteDTO deliveryReceiptItem) {
        OrderLine orderLine = getOrderLine(deliveryReceiptItem.getOrderLineId());
        orderLine.setFreeQty(deliveryReceiptItem.getQuantityUG());
        updateItem(orderLine);
    }

    private void updateItem(OrderLine orderLine) {
        orderLine.setUpdated(true);
        orderLine.setUpdatedAt(LocalDateTime.now());
        orderLineService.save(orderLine);
    }

    @Override
    public void updateQuantityReceived(DeliveryReceiptItemLiteDTO deliveryReceiptItem) {
        OrderLine orderLine = getOrderLine(deliveryReceiptItem.getOrderLineId());
        orderLine.setQuantityReceived(deliveryReceiptItem.getQuantityReceivedTmp());
        updateItem(orderLine);
    }

    @Override
    public void batchUpdateQuantityReceived(List<DeliveryReceiptItemLiteDTO> deliveryReceiptItems) {
        Set<Integer> ids = new HashSet<>();
        LocalDate orderDate = null;
        Map<Integer, Integer> orderLineHashMap = new HashMap<>();
        for (DeliveryReceiptItemLiteDTO item : deliveryReceiptItems) {
            OrderLineId orderLineId = item.getOrderLineId();
            ids.add(orderLineId.getId());
            orderLineHashMap.put(orderLineId.getId(), item.getQuantityReceivedTmp());
            if (orderDate == null) {
                orderDate = item.getOrderLineId().getOrderDate();
            }
        }
        List<OrderLine> orderLines = orderLineService.findAllByOrderLineIdIn(ids, orderDate);
        for (OrderLine orderLine : orderLines) {
            orderLine.setQuantityReceived(orderLineHashMap.get(orderLine.getId().getId()));
            orderLine.setUpdated(true);
            orderLine.setUpdatedAt(LocalDateTime.now());
        }

        orderLineService.saveAll(orderLines);
    }

    @Override
    public ReceptionScanResultDTO processScanReception(Integer commandeId, String rawScan) {
        // Parser le code scanné (EAN-8, EAN-13, CIP-7, CIP-13, GS1 DataMatrix)
        var parsedOpt = dataMatrixParserService.parse(rawScan);
        BarcodeType barcodeType = dataMatrixParserService.detectBarcodeType(rawScan);

        if (parsedOpt.isEmpty()) {
            return new ReceptionScanResultDTO(
                    false,
                    null,
                    null,
                    null,
                    false,
                    null,
                    null,
                    "Format de code non reconnu",
                    barcodeType,
                    null,
                    ReceptionScanResultDTO.FmdStatus.ABSENT,
                    1,
                    null);
        }

        DataMatrixInfo parsed = parsedOpt.get();
        String cip = parsed.getProductCode();

        if (cip == null || cip.isBlank()) {
            return new ReceptionScanResultDTO(
                    false,
                    null,
                    null,
                    null,
                    false,
                    null,
                    null,
                    "Aucun code produit identifié dans le scan",
                    barcodeType,
                    null,
                    ReceptionScanResultDTO.FmdStatus.ABSENT,
                    1,
                    DataMatrixHintDTO.fromParsed(parsed));
        }

        // Identifier la ligne de commande : chaque code candidat du scan est confronté aux codes
        // du catalogue et aux codes alternatifs mémorisés aux réceptions précédentes.
        OrderLine line = null;
        for (String code : productCodeResolverService.listerCodesCandidats(parsed)) {
            line = orderLineRepository
                    .findFirstByCommandeIdAndAnyCode(commandeId, code)
                    .orElse(null);
            if (line != null) {
                break;
            }
        }
        if (line == null) {
            // Le produit n'est pas identifié, mais le lot et la péremption lus sur la boîte le
            // sont : ils sont remontés pour pré-remplir la résolution manuelle.
            return new ReceptionScanResultDTO(
                    false,
                    null,
                    null,
                    cip,
                    false,
                    parsed.batchNumber(),
                    null,
                    "Code " + cip + " absent de la commande",
                    barcodeType,
                    parsed.serialNumber(),
                    ReceptionScanResultDTO.FmdStatus.ABSENT,
                    parsed.scannedQty(),
                    DataMatrixHintDTO.fromParsed(parsed));
        }

        // Vérification FMD — numéro de série (AI 21)
        String serialNumber = parsed.serialNumber();
        ReceptionScanResultDTO.FmdStatus fmdStatus;
        String fmdWarning = null;
        Integer produitId = line.getFournisseurProduit().getProduit().getId();

        if (serialNumber != null && !serialNumber.isBlank()) {
            boolean duplicate = lotRepository.existsBySerialNumberAndProduitId(serialNumber, produitId);
            if (duplicate) {
                fmdStatus = ReceptionScanResultDTO.FmdStatus.DUPLICATE;
                fmdWarning =
                        "⚠ Numéro de série FMD déjà enregistré pour ce produit — vérifiez l'authenticité de la boîte";
            } else {
                fmdStatus = ReceptionScanResultDTO.FmdStatus.PRESENT;
            }
        } else {
            fmdStatus = ReceptionScanResultDTO.FmdStatus.ABSENT;
        }

        // Incrémenter la quantité reçue (AI 37 si présent, sinon +1)
        int increment = parsed.scannedQty() > 0 ? parsed.scannedQty() : 1;
        int newQty = (line.getQuantityReceived() == null ? 0 : line.getQuantityReceived()) + increment;
        line.setQuantityReceived(newQty);
        updateItem(line);

        // Créer le lot automatiquement si DataMatrix complet + APP_GESTION_LOT actif
        boolean lotCreated = false;
        String lotNumero = null;
        LotDTO lotDTO = null;

        boolean gestionLotActif = appConfigurationService.useLot().orElse(false);
        if (parsed.hasBatchInfo() && parsed.hasExpiryDate()) {
            lotNumero = parsed.batchNumber();
            // Un lot déduit par motif d'un code non-GS1 ne crée rien : il n'est que proposé à
            // l'écran, où le pharmacien le confirme. Une date mal lue fausserait le FEFO.
            if (gestionLotActif && parsed.hasBatchInfoCertaine()) {
                Lot lot = new Lot();
                lot.setOrderLine(line);
                lot.setNumLot(parsed.batchNumber());
                lot.setExpiryDate(parsed.expiryDate());
                lot.setManufacturingDate(parsed.manufacturingDate());
                lot.setQuantity(increment);
                lot.setFreeQty(0);
                lot.setCurrentQuantity(increment);
                lot.setCreatedDate(LocalDateTime.now());
                lot.setProduit(line.getFournisseurProduit().getProduit());
                lot.setPrixAchat(line.getOrderCostAmount());
                lot.setPrixUnit(line.getOrderUnitPrice());
                lot.setStatut(StatutLot.IN_PROGRESS);
                if (fmdStatus == ReceptionScanResultDTO.FmdStatus.PRESENT) {
                    lot.setSerialNumber(serialNumber);
                }
                lotDTO = new LotDTO(lotRepository.save(lot));
                lotCreated = true;
            } else {
                // Gestion de lot inactive, ou valeurs seulement proposées :
                // retourner le lot parsé pour pré-remplir le formulaire côté UI
                lotDTO = new LotDTO().setNumLot(parsed.batchNumber()).setExpiryDate(parsed.expiryDate());
            }
        }

        String produitLibelle = line.getFournisseurProduit() != null
                        && line.getFournisseurProduit().getProduit() != null
                ? line.getFournisseurProduit().getProduit().getLibelle()
                : null;

        return new ReceptionScanResultDTO(
                true,
                (long) Objects.requireNonNull(line.getId()).getId(),
                produitLibelle,
                cip,
                lotCreated,
                lotNumero,
                lotDTO,
                fmdWarning,
                barcodeType,
                serialNumber,
                fmdStatus,
                increment,
                null);
    }

    private OrderLine getOrderLine(OrderLineId id) {
        return this.orderLineService.findOneById(id).orElse(null);
    }

    @Override
    public void updateOrderUnitPrice(DeliveryReceiptItemLiteDTO deliveryReceiptItem) {
        OrderLine orderLine = getOrderLine(deliveryReceiptItem.getOrderLineId());
        orderLine.setOrderUnitPrice(deliveryReceiptItem.getOrderUnitPrice());
        updateItem(orderLine);
    }

    @Override
    public void updateTva(DeliveryReceiptItemLiteDTO deliveryReceiptItem) {
        OrderLine orderLine = getOrderLine(deliveryReceiptItem.getOrderLineId());
        orderLine.setTva(new Tva().setId(deliveryReceiptItem.getTvaId()));
        updateItem(orderLine);
    }

    @Override
    public void updateDatePeremption(DeliveryReceiptItemLiteDTO deliveryReceiptItem) {
        OrderLine orderLine = getOrderLine(deliveryReceiptItem.getOrderLineId());
        // orderLine.setDatePeremption(deliveryReceiptItem.getDatePeremptionTmp());
        updateItem(orderLine);
    }

    private void updateReceivedQty(OrderLine orderLine) {
        orderLine.setQuantityReceived(
                nonNull(orderLine.getQuantityReceived())
                        ? orderLine.getQuantityReceived()
                        : orderLine.getQuantityRequested());
    }

    private int getTotalStockQuantity(StockProduit stockProduit) {
        return stockProduit.getQtyStock() + Objects.requireNonNullElse(stockProduit.getQtyUG(), 0);
    }

    private Commande buildDeliveryReceipt(DeliveryReceiptLiteDTO deliveryReceiptLite, Commande commande) {
        verifierDateDeLivraison(deliveryReceiptLite.getReceiptDate(), commande.getOrderDate());
        commande.setReceiptDate(deliveryReceiptLite.getReceiptDate());
        commande.setUpdatedAt(LocalDateTime.now());
        commande.setGrossAmount(deliveryReceiptLite.getReceiptAmount());
        commande.setDiscountAmount(0);
        commande.setTaxAmount(deliveryReceiptLite.getTaxAmount());
        commande.setReceiptReference(deliveryReceiptLite.getReceiptReference());
        commande.setHtAmount(deliveryReceiptLite.getReceiptAmount());
        commande.setFinalAmount(commande.getHtAmount());
        return commande;
    }

    /**
     * La date de livraison va de la création du bon à aujourd'hui. Un bon n'est pas livré avant d'avoir été créé : les
     * achats se comptent à la date de livraison, la table des commandes est partitionnée par date de création, et les
     * rapports bornent la date de création par la date de livraison. Ni dans le futur : un achat de demain fausserait
     * le tableau du jour. Le formulaire applique les mêmes bornes.
     */
    static void verifierDateDeLivraison(LocalDate dateDeLivraison, LocalDate dateDeCreation) {
        if (dateDeLivraison == null) {
            return;
        }
        if (dateDeCreation != null && dateDeLivraison.isBefore(dateDeCreation)) {
            throw new GenericError(
                    String.format(
                            "La date de livraison (%s) ne peut pas être antérieure à la date de création du bon (%s)",
                            dateDeLivraison, dateDeCreation),
                    "dateLivraisonAnterieure");
        }
        if (dateDeLivraison.isAfter(LocalDate.now())) {
            throw new GenericError(
                    String.format("La date de livraison (%s) ne peut pas être dans le futur", dateDeLivraison),
                    "dateLivraisonFuture");
        }
    }

    private DeliveryReceiptLiteDTO fromEntity(Commande commande) {
        return new DeliveryReceiptLiteDTO()
                .setCommandeId(Objects.requireNonNull(commande.getId()))
                .setId(Objects.requireNonNull(commande.getId()).getId())
                .setHtAmount(commande.getHtAmount())
                .setReceiptAmount(commande.getGrossAmount())
                .setFinalAmount(commande.getFinalAmount())
                .setReceiptDate(commande.getReceiptDate())
                .setReceiptReference(commande.getReceiptReference())
                .setTaxAmount(commande.getTaxAmount());
    }

    private Commande importNewBon(UploadDeleiveryReceiptDTO uploadDeleiveryReceipt) {
        DeliveryReceiptLiteDTO deliveryReceipt = uploadDeleiveryReceipt.getDeliveryReceipt();
        Commande commande = new Commande();
        commande.setId(commandeIdGeneratorService.getNextIdAsInt());
        commande.setOrderDate(LocalDate.now());
        commande.setCreatedAt(LocalDateTime.now());
        commande.setUpdatedAt(commande.getCreatedAt());
        commande.setUser(storageService.getUser());
        commande.setFournisseur(this.fournisseurRepository.getReferenceById(uploadDeleiveryReceipt.getFournisseurId()));
        commande.setOrderReference(referenceService.buildNumCommande());
        verifierDateDeLivraison(deliveryReceipt.getReceiptDate(), commande.getOrderDate());
        commande.setReceiptDate(deliveryReceipt.getReceiptDate());
        commande.setUpdatedAt(LocalDateTime.now());
        commande.setGrossAmount(deliveryReceipt.getReceiptAmount());
        commande.setDiscountAmount(0);
        commande.setTaxAmount(deliveryReceipt.getTaxAmount());
        commande.setReceiptReference(deliveryReceipt.getReceiptReference());
        // taxAmount est un montant de taxe, pas un taux : le HT s'obtient par soustraction
        commande.setHtAmount(commande.getGrossAmount() - commande.getTaxAmount());
        // deliveryReceipt.setOrderReference(deliveryReceipt.getReceiptReference());
        commandeRepository.save(commande);
        return commande;
    }

    private Optional<OrderLine> findInMap(Map<Integer, OrderLine> longOrderLineMap, Integer fourniseurProduitId) {
        if (longOrderLineMap.containsKey(fourniseurProduitId)) {
            return Optional.of(longOrderLineMap.get(fourniseurProduitId));
        }
        return Optional.empty();
    }

    private void updateReceiptItemFromRecord(OrderLine orderLine, int quantityReceived, int quantityUg, int taxAmount) {
        orderLine.setFreeQty(orderLine.getFreeQty() + quantityUg);
        orderLine.setQuantityReceived(orderLine.getQuantityReceived() + quantityReceived);
        orderLine.setQuantityRequested(orderLine.getQuantityReceived());
        orderLine.setTaxAmount(orderLine.getTaxAmount() + taxAmount);
    }

    private void updateInRecord(
            /* DeliveryReceipt deliveryReceipt,*/
            OrderLine orderLine,
            int quantityReceived,
            int taxAmount,
            /* int oldQty,
            int oldTaxAmount,*/
            int quantitUg) {
        updateReceiptItemFromRecord(orderLine, quantityReceived, quantitUg, taxAmount);
        /*  updateDeliveryReceiptAmountDuringUploading(deliveryReceipt, orderLine, oldQty,
        oldTaxAmount);*/
    }

    private OrderLine buildDeliveryReceiptItemFromRecord(
            FournisseurProduit fournisseurProduit,
            int quantityRequested,
            int quantityReceived,
            int orderCostAmount,
            int orderUnitPrice,
            int quantityUg,
            int stock,
            int taxeAmount,
            Commande commande) {
        OrderLine orderLine = this.orderLineService.buildDeliveryReceiptItemFromRecord(
                fournisseurProduit,
                quantityRequested,
                quantityReceived,
                orderCostAmount,
                orderUnitPrice,
                quantityUg,
                stock,
                taxeAmount,
                commande);

        commande.getOrderLines().add(orderLine);

        return orderLine;
    }

    private void createInRecord(
            Map<Integer, OrderLine> longOrderLineMap,
            Commande deliveryReceipt,
            FournisseurProduit fournisseurProduit,
            int quantityRequested,
            int quantityReceived,
            int orderCostAmount,
            int orderUnitPrice,
            int quantityUg,
            int currentStock,
            int taxAmount) {
        createInRecord(
                longOrderLineMap,
                deliveryReceipt,
                fournisseurProduit,
                quantityRequested,
                quantityReceived,
                orderCostAmount,
                orderUnitPrice,
                quantityUg,
                currentStock,
                taxAmount,
                null,
                null);
    }

    private void createInRecord(
            Map<Integer, OrderLine> longOrderLineMap,
            Commande deliveryReceipt,
            FournisseurProduit fournisseurProduit,
            int quantityRequested,
            int quantityReceived,
            int orderCostAmount,
            int orderUnitPrice,
            int quantityUg,
            int currentStock,
            int taxAmount,
            String lotNumber,
            LocalDate expirationDate) {
        OrderLine orderLineNew = this.orderLineService.save(buildDeliveryReceiptItemFromRecord(
                fournisseurProduit,
                quantityRequested,
                quantityReceived,
                orderCostAmount,
                orderUnitPrice,
                quantityUg,
                currentStock,
                taxAmount,
                deliveryReceipt));
        buildLot(orderLineNew, quantityReceived, lotNumber, expirationDate, quantityUg);
        longOrderLineMap.put(fournisseurProduit.getId(), orderLineNew);
    }

    private void buildLot(
            OrderLine orderLine, int quantity, String lotNumber, LocalDate expirationDate, int freeQuantity) {
        if (StringUtils.isNotBlank(lotNumber)) {
            Lot lot = new Lot()
                    .setOrderLine(orderLine)
                    .setProduit(orderLine.getFournisseurProduit().getProduit())
                    .setNumLot(lotNumber)
                    .setFreeQty(freeQuantity)
                    .setExpiryDate(expirationDate)
                    .setQuantity(quantity)
                    .setCurrentQuantity(quantity)
                    .setCreatedDate(LocalDateTime.now())
                    .setStatut(StatutLot.IN_PROGRESS);
            lot.setPrixAchat(orderLine.getOrderCostAmount());
            lot.setPrixUnit(orderLine.getOrderUnitPrice());
            orderLine.getLots().add(lot);
        }
    }

    private CommandeResponseDTO uploadCSVFormat(
            Commande commande, CommandeModel commandeModel, MultipartFile multipartFile) throws IOException {
        List<OrderItem> items = new ArrayList<>();
        Map<Integer, OrderLine> longOrderLineMap = new HashMap<>();
        CsvImportStrategy strategy = switch (commandeModel) {
            case LABOREX -> CsvImportStrategy.LABOREX;
            case COPHARMED -> CsvImportStrategy.COPHARMED;
            case DPCI -> CsvImportStrategy.DPCI;
            case TEDIS -> CsvImportStrategy.TEDIS;
            case CIP_QTE_PA -> CsvImportStrategy.CIP_QTE_PA;
            case CIP_QTE -> CsvImportStrategy.CIP_QTE;
        };
        CommandeResponseDTO commandeResponseDTO =
                processCsvUpload(commande, multipartFile, items, longOrderLineMap, strategy);
        return commandeResponseDTO.setEntity(fromEntity(this.commandeRepository.save(commande)));
    }

    private CommandeResponseDTO uploadTXTFormat(Commande commande, MultipartFile multipartFile) throws IOException {
        List<OrderItem> items = new ArrayList<>();
        Map<Integer, OrderLine> longOrderLineMap = new HashMap<>();
        int fournisseurId = commande.getFournisseur().getId();
        int totalItemCount = 0;
        int succesCount = 0;
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(multipartFile.getInputStream()))) {
            String line;
            while ((line = reader.readLine()) != null) {
                String[] re = line.split("\t");
                String codeProduit = re[0];
                totalItemCount++;
                int quantityReceived = Integer.parseInt(re[3]);
                int orderCostAmount = Integer.parseInt(re[2]);
                int orderUnitPrice = Integer.parseInt(re[5]);
                Optional<FournisseurProduit> fournisseurProduitOptional =
                        orderLineService.getFournisseurProduitByCriteria(codeProduit, fournisseurId);
                if (fournisseurProduitOptional.isPresent()) {
                    FournisseurProduit fournisseurProduit = fournisseurProduitOptional.get();

                    int currentStock = orderLineService.produitTotalStockWithQantitUg(fournisseurProduit.getProduit());
                    findInMap(longOrderLineMap, fournisseurProduit.getId())
                            .ifPresentOrElse(
                                    orderLine -> updateInRecord(orderLine, quantityReceived, 0, 0),
                                    () -> createInRecord(
                                            longOrderLineMap,
                                            commande,
                                            fournisseurProduit,
                                            quantityReceived,
                                            quantityReceived,
                                            orderCostAmount,
                                            orderUnitPrice,
                                            0,
                                            currentStock,
                                            0));
                    succesCount++;
                } else {
                    items.add(new OrderItem()
                            .setProduitCip(codeProduit)
                            .setProduitEan(codeProduit)
                            .setQuantityRequested(quantityReceived)
                            .setQuantityReceived(quantityReceived)
                            .setMontant((double) orderUnitPrice));
                }
            }
        } catch (IOException e) {
            log.debug("{0}", e);
            throw e;
        }

        return buildCommandeResponseDTO(commande, items, totalItemCount, succesCount);
    }

    private CommandeResponseDTO buildCommandeResponseDTO(
            Commande commande, List<OrderItem> items, int totalItemCount, int succesCount) {
        return new CommandeResponseDTO()
                .setFailureCount(items.size())
                .setItems(items)
                .setReference(commande.getReceiptReference())
                .setSuccesCount(succesCount)
                .setTotalItemCount(totalItemCount);
    }

    private CommandeResponseDTO processCsvUpload(
            Commande commande,
            MultipartFile multipartFile,
            List<OrderItem> items,
            Map<Integer, OrderLine> longOrderLineMap,
            CsvImportStrategy strategy)
            throws IOException {
        int totalItemCount = 0;
        int succesCount = 0;
        int fournisseurId = commande.getFournisseur().getId();
        CSVFormat csvFormat = CSVFormat.EXCEL.builder().setDelimiter(';').get();

        try (Reader reader = new InputStreamReader(multipartFile.getInputStream());
                CSVParser parser = CSVParser.builder()
                        .setReader(reader)
                        .setFormat(csvFormat)
                        .get()) {
            for (CSVRecord csvRecord : parser) {
                Optional<ParsedCsvRecord> parsedOpt = strategy.extract(csvRecord, totalItemCount++);
                if (parsedOpt.isEmpty()) continue;
                ParsedCsvRecord rec = parsedOpt.get();

                Optional<FournisseurProduit> fpOpt =
                        orderLineService.getFournisseurProduitByCriteria(rec.codeProduit(), fournisseurId);
                if (fpOpt.isPresent()) {
                    FournisseurProduit fournisseurProduit = fpOpt.get();
                    int currentStock = orderLineService.produitTotalStockWithQantitUg(fournisseurProduit.getProduit());
                    int orderUnitPrice =
                            rec.orderUnitPrice() > 0 ? rec.orderUnitPrice() : fournisseurProduit.getPrixUni();
                    int orderCostAmount =
                            rec.orderCostAmount() > 0 ? rec.orderCostAmount() : fournisseurProduit.getPrixAchat();

                    findInMap(longOrderLineMap, fournisseurProduit.getId())
                            .ifPresentOrElse(
                                    orderLine -> {
                                        updateInRecord(
                                                orderLine, rec.quantityReceived(), rec.taxAmount(), rec.quantityUg());
                                        buildLot(
                                                orderLine,
                                                rec.quantityReceived(),
                                                rec.lotNumber(),
                                                rec.expirationDate(),
                                                rec.quantityUg());
                                    },
                                    () -> createInRecord(
                                            longOrderLineMap,
                                            commande,
                                            fournisseurProduit,
                                            rec.quantityRequested(),
                                            rec.quantityReceived(),
                                            orderCostAmount,
                                            orderUnitPrice,
                                            rec.quantityUg(),
                                            currentStock,
                                            rec.taxAmount(),
                                            rec.lotNumber(),
                                            rec.expirationDate()));
                    succesCount++;
                } else {
                    items.add(strategy.onFailure(csvRecord, rec));
                }
            }
        } catch (IOException e) {
            log.debug("{0}", e);
            throw e;
        }
        return buildCommandeResponseDTO(commande, items, succesCount + items.size(), succesCount);
    }

    private void saveLignesBonEchouees(CommandeResponseDTO commandeResponse, Integer deliveryReceiptId) {
        if (Objects.isNull(commandeResponse) || commandeResponse.getItems().isEmpty()) {
            return;
        }
        this.importationEchoueService.save(deliveryReceiptId, false, commandeResponse.getItems());
    }

    private void saveItem(OrderLine orderLine) {
        FournisseurProduit fournisseurProduit = orderLine.getFournisseurProduit();
        orderLine.setUpdatedAt(LocalDateTime.now());
        orderLine.setQuantityReceived(
                nonNull(orderLine.getQuantityReceived())
                        ? orderLine.getQuantityReceived()
                        : orderLine.getQuantityRequested());
        orderLine.setInitStock(produitService.getProductTotalStock(
                fournisseurProduit.getProduit().getId()));
        orderLine.setFinalStock(orderLine.getInitStock() + (orderLine.getQuantityReceived() + orderLine.getFreeQty()));
        Produit produit = fournisseurProduit.getProduit();
        if (orderLine.getTva() != null) {
            produit.setTva(orderLine.getTva());
            produitService.update(produit);
        }
        //  orderLineService.save(orderLine);
    }

    @Override
    @Transactional(readOnly = true)
    public List<PutawayPreviewItemDTO> getPutawayPreview(Integer commandeId, LocalDate orderDate) {
        Commande commande = commandeRepository.getReferenceById(new CommandeId(commandeId, orderDate));
        Storage rayon = storageService.getDefaultConnectedUserMainStorage();
        Storage reserve = storageService.getDefaultConnectedUserReserveStorage();

        return commande.getOrderLines().stream()
                .map(ol -> ol.getFournisseurProduit().getProduit())
                .distinct()
                .flatMap(produit -> {
                    StockProduit rayonSp = null;
                    StockProduit reserveSp = null;
                    for (StockProduit sp : produit.getStockProduits()) {
                        if (sp.getStorage().getId().equals(rayon.getId())) rayonSp = sp;
                        if (sp.getStorage().getId().equals(reserve.getId())) reserveSp = sp;
                    }
                    if (rayonSp == null || reserveSp == null) return java.util.stream.Stream.empty();
                    Integer maxiRayon = rayonSp.getStockMaxi();
                    if (maxiRayon == null || maxiRayon <= 0) return java.util.stream.Stream.empty();
                    int overflow = rayonSp.getTotalStockQuantity() - maxiRayon;
                    if (overflow <= 0) return Stream.empty();

                    var fp = produit.getFournisseurProduitPrincipal();
                    String classe = produit.getClasseCriticite() != null
                            ? produit.getClasseCriticite().getCode()
                            : "B";
                    return Stream.of(new PutawayPreviewItemDTO(
                            produit.getId(),
                            produit.getLibelle(),
                            fp != null ? fp.getCodeCip() : null,
                            rayonSp.getTotalStockQuantity(),
                            maxiRayon,
                            overflow,
                            reserveSp.getTotalStockQuantity(),
                            classe));
                })
                .sorted(Comparator.comparingInt(item -> switch (item.classePareto()) {
                    case "A+" -> 0;
                    case "A" -> 1;
                    case "B" -> 2;
                    case "C" -> 3;
                    default -> 4;
                }))
                .toList();
    }

    /**
     * Applique la politique de rangement rayon → réserve selon la config {@code APP_PUTAWAY_MODE}.
     *
     * <ul>
     *   <li>{@code AUTO}      : transfert implicite, sans confirmation.</li>
     *   <li>{@code MANUAL}    : transfert uniquement si {@code doTransfer=true} dans la requête
     *                           (le frontend a affiché le modal et l'utilisateur a confirmé).</li>
     *   <li>{@code ALL_RAYON} : aucun transfert — les suggestions sont tout de même créées
     *                           mais non exécutées.</li>
     * </ul>
     */
    private void applyPutawayPolicy(Commande deliveryReceipt, DeliveryReceiptLiteDTO dto) {
        PutawayMode mode = appConfigurationService.getPutawayMode();
        boolean shouldTransfer = switch (mode) {
            case AUTO -> true;
            case MANUAL -> Boolean.TRUE.equals(dto.getDoTransfer());
            case ALL_RAYON -> false;
        };
        if (!shouldTransfer) return;

        Set<Integer> produitIds = deliveryReceipt.getOrderLines().stream()
                .map(ol -> ol.getFournisseurProduit().getProduit().getId())
                .collect(Collectors.toSet());
        suggestionReassortService.autoExecuteOverflowForProducts(produitIds);
    }

    private void mergeLots(OrderLine orderLine, LocalDate receiptDate) {
        if (CollectionUtils.isEmpty(orderLine.getLots())) {
            return;
        }
        var principalStorage = storageService.getDefaultConnectedUserMainStorage();

        orderLine.getLots().forEach(lot -> {
            lot.setStatut(StatutLot.AVAILABLE);
            lot.setUpdated(LocalDateTime.now());
            lotRepository.save(lot);
            lotReceptionRepository.save(buildLotReception(
                    lot, orderLine, lot.getQuantity(), lot.getFreeQty(), lot.getPrixAchat(), receiptDate));
            // FEFO : créditer le lot existant dans le storage PRINCIPAL
            lotStockLocationService.credit(lot, principalStorage, lot.getQuantity());
        });
    }

    /**
     * Crée les {@code LotStockLocation} pour les nouveaux lots (après flush en cascade).
     * Les lots encore présents dans {@code orderLine.getLots()} sont des lots créés pour
     * la première fois et ont maintenant un ID généré.
     */
    private void saveLotStockLocations(Commande deliveryReceipt) {
        var principalStorage = storageService.getDefaultConnectedUserMainStorage();
        deliveryReceipt
                .getOrderLines()
                .forEach(orderLine -> orderLine
                        .getLots()
                        .forEach(lot -> lotStockLocationService.credit(
                                lot,
                                principalStorage,
                                lot.getCurrentQuantity() != null ? lot.getCurrentQuantity() : lot.getQuantity())));
    }

    /**
     * Sauvegarde les LotReception pour les lots nouvellement créés (après flush en cascade).
     * Les lots restants dans orderLine.lots sont des nouveaux lots qui viennent d'être persistés
     * et ont maintenant un ID généré par la base.
     */
    private void saveLotReceptions(Commande commande, LocalDate receiptDate) {
        commande.getOrderLines()
                .forEach(orderLine -> orderLine
                        .getLots()
                        .forEach(lot -> lotReceptionRepository.save(buildLotReception(
                                lot,
                                orderLine,
                                lot.getQuantity(),
                                lot.getFreeQty(),
                                lot.getPrixAchat(),
                                receiptDate))));
    }

    private boolean isLotMinExpiryValid(OrderLine orderLine, LocalDate minAcceptableDate) {
        if (!BooleanUtils.isTrue(orderLine.getFournisseurProduit().getProduit().getCheckExpiryDate())) {
            return true;
        }
        if (CollectionUtils.isEmpty(orderLine.getLots())) {
            return true;
        }

        return orderLine.getLots().stream()
                .filter(lot -> lot.getExpiryDate() != null)
                .noneMatch(lot -> lot.getExpiryDate().isBefore(minAcceptableDate));
    }

    private LotReception buildLotReception(
            Lot lot, OrderLine orderLine, int quantityReceived, int freeQty, Integer prixAchat, LocalDate receiptDate) {
        return new LotReception()
                .setLot(lot)
                .setOrderLine(orderLine)
                .setQuantityReceived(quantityReceived)
                .setFreeQty(freeQty)
                .setPrixAchat(prixAchat != null ? prixAchat : 0)
                .setReceiptDate(receiptDate)
                .setCreatedAt(LocalDateTime.now());
    }

    private void updateFournisseurProduit(OrderLine orderLine, FournisseurProduit fournisseurProduit, Produit produit) {
        int montantAdditionel =
                produit.getTableau() != null ? produit.getTableau().getValue() : 0;
        boolean prixAchatChanged = orderLine.getOrderCostAmount().compareTo(fournisseurProduit.getPrixAchat()) != 0;
        boolean prixUniChanged = (orderLine.getOrderUnitPrice() + montantAdditionel)
                != (fournisseurProduit.getPrixUni() + montantAdditionel);

        if (prixAchatChanged || prixUniChanged) {
            priceHistoryRepository.save(new FournisseurProduitPriceHistory()
                    .setFournisseurProduit(fournisseurProduit)
                    .setOldPrixAchat(fournisseurProduit.getPrixAchat())
                    .setNewPrixAchat(
                            prixAchatChanged ? orderLine.getOrderCostAmount() : fournisseurProduit.getPrixAchat())
                    .setOldPrixUni(fournisseurProduit.getPrixUni())
                    .setNewPrixUni(prixUniChanged ? orderLine.getOrderUnitPrice() : fournisseurProduit.getPrixUni())
                    .setChangedAt(LocalDateTime.now())
                    .setChangedBy(storageService.getUser())
                    .setCommandeId(orderLine.getCommande().getId().getId())
                    .setReceiptReference(orderLine.getCommande().getReceiptReference()));
            if (prixAchatChanged) {
                fournisseurProduit.setPrixAchat(orderLine.getOrderCostAmount());
            }
            if (prixUniChanged) {
                fournisseurProduit.setPrixUni(orderLine.getOrderUnitPrice());
            }
        }

        fournisseurProduitService.update(fournisseurProduit);
    }
}
