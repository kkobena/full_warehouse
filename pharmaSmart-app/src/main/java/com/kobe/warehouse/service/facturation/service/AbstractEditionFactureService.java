package com.kobe.warehouse.service.facturation.service;

import com.kobe.warehouse.domain.AppConfiguration;
import com.kobe.warehouse.domain.FactureTiersPayant;
import com.kobe.warehouse.domain.RepartitionTiersPayantParTva;
import com.kobe.warehouse.domain.ThirdPartySaleLine;
import com.kobe.warehouse.domain.TiersPayant;
import com.kobe.warehouse.domain.enumeration.OrigineGeneration;
import com.kobe.warehouse.domain.enumeration.SalesStatut;
import com.kobe.warehouse.repository.FacturationRepository;
import com.kobe.warehouse.repository.ThirdPartySaleLineRepository;
import com.kobe.warehouse.service.UserService;
import com.kobe.warehouse.service.errors.GenericError;
import com.kobe.warehouse.service.errors.InvoiceEmptyDataException;
import com.kobe.warehouse.service.facturation.dto.EditionSearchParams;
import com.kobe.warehouse.service.facturation.dto.FactureEditionResponse;
import com.kobe.warehouse.service.id_generator.FactureIdGeneratorService;
import com.kobe.warehouse.service.id_generator.InvoiceGenerationCodeGeneratorService;
import com.kobe.warehouse.service.sale.impl.ConsommationPlafondService;
import com.kobe.warehouse.service.settings.AppConfigurationService;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.Year;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.Collectors;
import org.apache.commons.lang3.StringUtils;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.CollectionUtils;

@Service
@Transactional
public abstract class AbstractEditionFactureService implements EditionService {

    private final ThirdPartySaleLineRepository thirdPartySaleLineRepository;
    private final FacturationRepository facturationRepository;
    private final AppConfigurationService appConfigurationService;
    private final UserService userService;
    private final FactureIdGeneratorService factureIdGeneratorService;
    private final InvoiceGenerationCodeGeneratorService invoiceGenerationCodeGeneratorService;

    protected AbstractEditionFactureService(
            ThirdPartySaleLineRepository thirdPartySaleLineRepository,
            FacturationRepository facturationRepository,
            AppConfigurationService appConfigurationService,
            UserService userService,
            FactureIdGeneratorService factureIdGeneratorService,
            InvoiceGenerationCodeGeneratorService invoiceGenerationCodeGeneratorService) {
        this.thirdPartySaleLineRepository = thirdPartySaleLineRepository;
        this.facturationRepository = facturationRepository;
        this.appConfigurationService = appConfigurationService;
        this.userService = userService;
        this.factureIdGeneratorService = factureIdGeneratorService;
        this.invoiceGenerationCodeGeneratorService = invoiceGenerationCodeGeneratorService;
    }

    private ConsommationPlafondService consommationPlafondService;

    @Autowired
    public void setConsommationPlafondService(ConsommationPlafondService consommationPlafondService) {
        this.consommationPlafondService = consommationPlafondService;
    }

    @Override
    @Transactional
    public FactureEditionResponse createFactureEdition(EditionSearchParams editionSearchParams)
            throws InvoiceEmptyDataException {
        commencerEdition();
        LocalDateTime dateCreation = LocalDateTime.now();
        int generationCode = getGenerationCode();
        saveAll(editionSearchParams, dateCreation, generationCode);
        return new FactureEditionResponse(generationCode, false);
    }

    protected abstract Specification<ThirdPartySaleLine> buildCriteria(EditionSearchParams editionSearchParams);

    /**
     * Une seule édition à la fois, et avant toute lecture : les dossiers non facturés et le dernier
     * numéro de facture doivent être lus <em>après</em> l'édition concurrente qu'on a attendue.
     */
    protected void commencerEdition() {
        this.facturationRepository.verrouillerEdition();
    }

    protected List<ThirdPartySaleLine> getDatas(EditionSearchParams editionSearchParams) {
        List<ThirdPartySaleLine> dossiers =
                this.thirdPartySaleLineRepository.findAll(this.buildCriteria(editionSearchParams));
        verrouillerFacturesProvisoiresReprises(dossiers);
        return dossiers;
    }

    /**
     * L'édition définitive reprend aussi les dossiers portés par une facture provisoire. Ces factures
     * ne se règlent plus, mais des règlements antérieurs à cette règle peuvent subsister : on les
     * verrouille, comme le fait l'annulation d'un règlement, puis on vérifie en base qu'aucune n'est
     * réglée. Déplacer les dossiers d'une facture réglée détacherait son
     * règlement de ce qu'il paie ; et un règlement validé entre la lecture des dossiers et ce verrou
     * serait écrasé par la sauvegarde de dossiers lus avant lui.
     */
    private void verrouillerFacturesProvisoiresReprises(List<ThirdPartySaleLine> dossiers) {
        Set<Long> provisoires = dossiers.stream()
                .map(ThirdPartySaleLine::getFactureTiersPayant)
                .filter(Objects::nonNull)
                .map(facture -> facture.getId().getId())
                .collect(Collectors.toSet());
        if (provisoires.isEmpty()) {
            return;
        }
        this.facturationRepository.verrouillerLignesEtFilles(provisoires);
        List<String> reglees = this.facturationRepository.numerosFacturesReglees(provisoires);
        if (!reglees.isEmpty()) {
            throw new GenericError(
                    "Les factures provisoires " + String.join(", ", reglees)
                            + " ont des règlements : annulez-les avant de refacturer leurs dossiers",
                    "factureProvisoireReglee");
        }
    }

    protected Specification<ThirdPartySaleLine> buildFetchSpecification(EditionSearchParams editionSearchParams) {
        Specification<ThirdPartySaleLine> thirdPartySaleLineSpecification =
                this.thirdPartySaleLineRepository.canceledCriteria();
        thirdPartySaleLineSpecification = thirdPartySaleLineSpecification.and(
                this.thirdPartySaleLineRepository.saleStatutsCriteria(Set.of(SalesStatut.CLOSED)));
        thirdPartySaleLineSpecification =
                thirdPartySaleLineSpecification.and(this.thirdPartySaleLineRepository.periodeCriteria(
                        editionSearchParams.startDate(), editionSearchParams.endDate()));
        if (editionSearchParams.factureProvisoire()) {
            thirdPartySaleLineSpecification =
                    thirdPartySaleLineSpecification.and(this.thirdPartySaleLineRepository.factureProvisoireCriteria());
        } else {
            thirdPartySaleLineSpecification =
                    thirdPartySaleLineSpecification.and(this.thirdPartySaleLineRepository.notBilledCriteria());
        }

        return thirdPartySaleLineSpecification;
    }

    protected Map<TiersPayant, List<ThirdPartySaleLine>> groupByTiersPayant(
            List<ThirdPartySaleLine> thirdPartySaleLines) {
        return thirdPartySaleLines.stream()
                .collect(Collectors.groupingBy(t -> t.getClientTiersPayant().getTiersPayant()));
    }

    private void saveAll(EditionSearchParams editionSearchParams, LocalDateTime dateCreation, int generationCode)
            throws InvoiceEmptyDataException {
        var year = dateCreation.getYear();
        var lastFactureNumero = getLastFactureNumero();
        AtomicInteger numero = new AtomicInteger(lastFactureNumero);
        List<ThirdPartySaleLine> thirdPartySaleLines = getDatas(editionSearchParams);
        if (CollectionUtils.isEmpty(thirdPartySaleLines)) {
            throw new InvoiceEmptyDataException();
        }

        Map<TiersPayant, List<ThirdPartySaleLine>> groupByTiersPayant = groupByTiersPayant(thirdPartySaleLines);
        groupByTiersPayant.forEach((tiersPayant, saleLines) -> this.buildAndSaveFacture(
                null,
                tiersPayant,
                saleLines,
                dateCreation,
                year,
                numero.incrementAndGet(),
                generationCode,
                editionSearchParams));
    }

    protected String getFactureNumber(int year, int count) {
        return year + "_" + StringUtils.leftPad(count + "", 4, "0");
    }

    protected int getGenerationCode() {
        return Integer.parseInt(LocalDate.now()
                .format(DateTimeFormatter.ofPattern("yyyyMM"))
                .concat(invoiceGenerationCodeGeneratorService.getNextIdAsString()));
    }

    protected void buildAndSaveFacture__(
            FactureTiersPayant factureGroup,
            TiersPayant tiersPayant,
            List<ThirdPartySaleLine> saleLines,
            LocalDateTime dateCreation,
            int year,
            int lastFactureNumero,
            int generationCode,
            EditionSearchParams editionSearchParams) {
        FactureTiersPayant factureTiersPayant = new FactureTiersPayant()
                .setId(this.factureIdGeneratorService.nextId())
                .setCreated(dateCreation)
                .setGenerationCode(generationCode)
                .setRemiseForfetaire(tiersPayant.getRemiseForfaitaire())
                .setUpdated(dateCreation)
                .setGroupeFactureTiersPayant(factureGroup)
                .setDebutPeriode(editionSearchParams.startDate())
                .setFinPeriode(editionSearchParams.endDate())
                .setFactureProvisoire(editionSearchParams.factureProvisoire())
                .setUser(this.userService.getUserOuSysteme())
                .setGroupeFactureTiersPayant(null)
                .setTiersPayant(tiersPayant)
                .setNumFacture(getFactureNumber(year, lastFactureNumero));
        if (factureGroup != null) {
            factureTiersPayant.setGroupeFactureTiersPayant(this.facturationRepository.saveAndFlush(factureGroup));
        }
        factureTiersPayant = this.facturationRepository.saveAndFlush(factureTiersPayant);
        List<RepartitionTiersPayantParTva> facturesRepartitions = new ArrayList<>();
        List<RepartitionTiersPayantParTva> finalFacturesRepartitions = new ArrayList<>();

        for (ThirdPartySaleLine saleLine : saleLines) {
            List<RepartitionTiersPayantParTva> repartitions = saleLine.getRepartitions();

            if (!CollectionUtils.isEmpty(repartitions)) {
                for (RepartitionTiersPayantParTva repartition : repartitions) {
                    factureTiersPayant.setMontantTtc(
                            factureTiersPayant.getMontantTtc().add(BigDecimal.valueOf(repartition.montantTtc())));
                    factureTiersPayant.setMontantTva(
                            factureTiersPayant.getMontantTva().add(BigDecimal.valueOf(repartition.montantTva())));
                    factureTiersPayant.setMontantNet(
                            factureTiersPayant.getMontantNet().add(BigDecimal.valueOf(repartition.montantNet())));
                    factureTiersPayant.setMontantHt(
                            factureTiersPayant.getMontantHt().add(BigDecimal.valueOf(repartition.montantHt())));
                    facturesRepartitions.add(repartition);
                }
            }
            saleLine.setFactureTiersPayant(factureTiersPayant);
            factureTiersPayant.getFacturesDetails().add(saleLine);
            thirdPartySaleLineRepository.saveAndFlush(saleLine);
        }
        Map<Integer, List<RepartitionTiersPayantParTva>> repartitionByTva =
                facturesRepartitions.stream().collect(Collectors.groupingBy(RepartitionTiersPayantParTva::tva));
        repartitionByTva.forEach((tva, repartitions) -> {
            BigDecimal montantTtc = BigDecimal.ZERO;
            BigDecimal montantTva = BigDecimal.ZERO;
            BigDecimal montantNet = BigDecimal.ZERO;
            BigDecimal montantHt = BigDecimal.ZERO;
            for (RepartitionTiersPayantParTva repartition : repartitions) {
                montantTtc = montantTtc.add(BigDecimal.valueOf(repartition.montantTtc()));
                montantTva = montantTva.add(BigDecimal.valueOf(repartition.montantTva()));
                montantNet = montantNet.add(BigDecimal.valueOf(repartition.montantNet()));
                montantHt = montantHt.add(BigDecimal.valueOf(repartition.montantHt()));
            }
            finalFacturesRepartitions.add(new RepartitionTiersPayantParTva(
                    montantTtc.doubleValue(),
                    montantTva.doubleValue(),
                    montantNet.doubleValue(),
                    montantHt.doubleValue(),
                    tva));
        });
        factureTiersPayant.setRepartitions(finalFacturesRepartitions);
    }

    protected void buildAndSaveFacture(
            FactureTiersPayant factureGroup,
            TiersPayant tiersPayant,
            List<ThirdPartySaleLine> saleLines,
            LocalDateTime dateCreation,
            int year,
            int lastFactureNumero,
            int generationCode,
            EditionSearchParams editionSearchParams) {

        FactureTiersPayant factureTiersPayant = buildAndPersistFacture(
                factureGroup, tiersPayant, dateCreation, year, lastFactureNumero, generationCode, editionSearchParams);
        List<RepartitionTiersPayantParTva> allRepartitions = attachSaleLinesToFacture(factureTiersPayant, saleLines);
        List<RepartitionTiersPayantParTva> aggregated = aggregateRepartitionsByTva(allRepartitions);
        applyTotalsAndRepartitions(factureTiersPayant, aggregated);
        this.facturationRepository.saveAndFlush(factureTiersPayant);
        cumulerSurFactureGroupe(factureGroup, factureTiersPayant);
        if (consommationPlafondService != null) {
            consommationPlafondService.reinitialiserALaFacturation(factureTiersPayant, saleLines);
        }
    }

    /**
     * Reporte les totaux d'une facture fille sur sa facture de groupe.
     *
     * <p>La facture de groupe naît sans montants — {@code buildGroupeFacture} ne pose qu'une
     * période, un numéro et un groupe — et {@link #applyTotalsAndRepartitions} ne s'applique
     * qu'aux filles. Elle restait donc à zéro alors qu'elle est une facture à part entière :
     * elle porte un numéro, elle se règle, et son {@code montant_regle} est bien tenu à jour.
     * Les indicateurs, qui somment {@code montant_net} sur les factures parentes, annonçaient
     * en conséquence un total facturé nul et un reste à recouvrer négatif.
     *
     * <p>Le cumul se fait ici plutôt que dans une passe finale : la fille vient d'être écrite,
     * ses répartitions TVA sont agrégées, et la parente est déjà attachée au contexte de
     * persistance par {@code buildAndPersistFacture}.
     */
    private void cumulerSurFactureGroupe(FactureTiersPayant factureGroup, FactureTiersPayant fille) {
        if (factureGroup == null) {
            return;
        }
        factureGroup.setMontantTtc(factureGroup.getMontantTtc().add(fille.getMontantTtc()));
        factureGroup.setMontantTva(factureGroup.getMontantTva().add(fille.getMontantTva()));
        factureGroup.setMontantNet(factureGroup.getMontantNet().add(fille.getMontantNet()));
        factureGroup.setMontantHt(factureGroup.getMontantHt().add(fille.getMontantHt()));
        this.facturationRepository.saveAndFlush(factureGroup);
    }

    private FactureTiersPayant buildAndPersistFacture(
            FactureTiersPayant factureGroup,
            TiersPayant tiersPayant,
            LocalDateTime dateCreation,
            int year,
            int numero,
            int generationCode,
            EditionSearchParams params) {
        FactureTiersPayant facture = new FactureTiersPayant()
                .setId(this.factureIdGeneratorService.nextId())
                .setCreated(dateCreation)
                .setUpdated(dateCreation)
                .setGenerationCode(generationCode)
                .setRemiseForfetaire(tiersPayant.getRemiseForfaitaire())
                .setTiersPayant(tiersPayant)
                .setDebutPeriode(params.startDate())
                .setFinPeriode(params.endDate())
                .setFactureProvisoire(params.factureProvisoire())
                .setOrigineGeneration(
                        Objects.requireNonNullElse(params.origineGeneration(), OrigineGeneration.MANUELLE))
                .setUser(this.userService.getUserOuSysteme())
                .setNumFacture(getFactureNumber(year, numero));

        if (factureGroup != null) {
            facture.setGroupeFactureTiersPayant(this.facturationRepository.saveAndFlush(factureGroup));
        }

        return this.facturationRepository.saveAndFlush(facture);
    }

    private List<RepartitionTiersPayantParTva> attachSaleLinesToFacture(
            FactureTiersPayant factureTiersPayant, List<ThirdPartySaleLine> saleLines) {
        List<RepartitionTiersPayantParTva> allRepartitions = new ArrayList<>();

        for (ThirdPartySaleLine saleLine : saleLines) {
            List<RepartitionTiersPayantParTva> repartitions = saleLine.getRepartitions();
            if (!CollectionUtils.isEmpty(repartitions)) {
                allRepartitions.addAll(repartitions);
            }
            saleLine.setFactureTiersPayant(factureTiersPayant);
            factureTiersPayant.getFacturesDetails().add(saleLine);
            thirdPartySaleLineRepository.saveAndFlush(saleLine);
        }

        return allRepartitions;
    }

    /**
     * Applique les totaux et les répartitions agrégées à la facture. Les montants sont dérivés des
     * répartitions agrégées (source unique de vérité) pour garantir la cohérence entre les deux.
     */
    private void applyTotalsAndRepartitions(FactureTiersPayant facture, List<RepartitionTiersPayantParTva> aggregated) {
        BigDecimal ttc = BigDecimal.ZERO;
        BigDecimal tva = BigDecimal.ZERO;
        BigDecimal net = BigDecimal.ZERO;
        BigDecimal ht = BigDecimal.ZERO;

        for (RepartitionTiersPayantParTva r : aggregated) {
            ttc = ttc.add(BigDecimal.valueOf(r.montantTtc()));
            tva = tva.add(BigDecimal.valueOf(r.montantTva()));
            net = net.add(BigDecimal.valueOf(r.montantNet()));
            ht = ht.add(BigDecimal.valueOf(r.montantHt()));
        }

        facture.setMontantTtc(ttc);
        facture.setMontantTva(tva);
        facture.setMontantNet(net);
        facture.setMontantHt(ht);
        facture.setRepartitions(aggregated);
    }

    private List<RepartitionTiersPayantParTva> aggregateRepartitionsByTva(
            List<RepartitionTiersPayantParTva> repartitions) {
        return repartitions.stream()
                .collect(Collectors.groupingBy(RepartitionTiersPayantParTva::tva))
                .entrySet()
                .stream()
                .map(entry -> sumRepartitionGroup(entry.getKey(), entry.getValue()))
                .toList();
    }

    private RepartitionTiersPayantParTva sumRepartitionGroup(int tva, List<RepartitionTiersPayantParTva> group) {
        BigDecimal ttc = BigDecimal.ZERO;
        BigDecimal tvaAmount = BigDecimal.ZERO;
        BigDecimal net = BigDecimal.ZERO;
        BigDecimal ht = BigDecimal.ZERO;

        for (RepartitionTiersPayantParTva r : group) {
            ttc = ttc.add(BigDecimal.valueOf(r.montantTtc()));
            tvaAmount = tvaAmount.add(BigDecimal.valueOf(r.montantTva()));
            net = net.add(BigDecimal.valueOf(r.montantNet()));
            ht = ht.add(BigDecimal.valueOf(r.montantHt()));
        }

        return new RepartitionTiersPayantParTva(
                ttc.doubleValue(), tvaAmount.doubleValue(), net.doubleValue(), ht.doubleValue(), tva);
    }

    protected int getLastFactureNumero() {
        String num = this.facturationRepository.findLatestFactureNumber();
        Year lastFactureDate = Year.now();
        int index = 0;
        if (org.springframework.util.StringUtils.hasLength(num)) {
            lastFactureDate = Year.parse(num.split("_")[0]);
            index = Integer.parseInt(num.split("_")[1]);
        }

        if (!lastFactureDate.equals(Year.now())
                && this.appConfigurationService
                        .findParamResetInvoiceNumberEveryYear()
                        .map(AppConfiguration::getValue)
                        .map(Integer::parseInt)
                        .filter(v -> v == 1)
                        .isPresent()) {
            index = 0;
        }

        return index;
    }
}
