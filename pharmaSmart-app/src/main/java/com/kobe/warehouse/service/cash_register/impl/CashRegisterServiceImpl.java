package com.kobe.warehouse.service.cash_register.impl;

import com.kobe.warehouse.constant.EntityConstant;
import com.kobe.warehouse.domain.AppConfiguration;
import com.kobe.warehouse.domain.AppUser;
import com.kobe.warehouse.domain.CashFund;
import com.kobe.warehouse.domain.CashRegister;
import com.kobe.warehouse.domain.CashRegisterItem;
import com.kobe.warehouse.domain.PaymentMode;
import com.kobe.warehouse.domain.enumeration.CashFundStatut;
import com.kobe.warehouse.domain.enumeration.CashFundType;
import com.kobe.warehouse.domain.enumeration.CashRegisterStatut;
import com.kobe.warehouse.domain.enumeration.CategorieChiffreAffaire;
import com.kobe.warehouse.domain.enumeration.PaymentGroup;
import com.kobe.warehouse.domain.enumeration.SalesStatut;
import com.kobe.warehouse.domain.enumeration.TypeFinancialTransaction;
import com.kobe.warehouse.repository.CashRegisterRepository;
import com.kobe.warehouse.service.UserService;
import com.kobe.warehouse.service.cash_register.CashFundService;
import com.kobe.warehouse.service.cash_register.CashRegisterService;
import com.kobe.warehouse.service.cash_register.dto.CashRegisterDTO;
import com.kobe.warehouse.service.cash_register.dto.CashRegisterSpecialisation;
import com.kobe.warehouse.service.cash_register.dto.CashRegisterTransactionSpecialisation;
import com.kobe.warehouse.service.cash_register.dto.CashRegisterVenteSpecialisation;
import com.kobe.warehouse.service.cash_register.dto.FetchCashRegisterParams;
import com.kobe.warehouse.service.errors.CashRegisterException;
import com.kobe.warehouse.service.errors.NonClosedCashRegisterException;
import com.kobe.warehouse.service.financiel_transaction.dto.PaymentType;
import com.kobe.warehouse.service.portee.PorteeMagasinService;
import com.kobe.warehouse.service.settings.AppConfigurationService;
import com.kobe.warehouse.service.utils.DateUtil;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

@Service
@Transactional
public class CashRegisterServiceImpl implements CashRegisterService {

    private final CashRegisterRepository cashRegisterRepository;
    private final AppConfigurationService appConfigurationService;
    private final CashFundService cashFundService;
    private final UserService userService;
    private final PorteeMagasinService porteeMagasinService;

    public CashRegisterServiceImpl(
            CashRegisterRepository cashRegisterRepository,
            AppConfigurationService appConfigurationService,
            CashFundService cashFundService,
            UserService userService,
            PorteeMagasinService porteeMagasinService) {
        this.cashRegisterRepository = cashRegisterRepository;
        this.appConfigurationService = appConfigurationService;
        this.cashFundService = cashFundService;
        this.userService = userService;
        this.porteeMagasinService = porteeMagasinService;
    }

    @Override
    public Optional<CashRegister> getOpiningCashRegisterByUser(AppUser user) throws CashRegisterException {
        /*  List<CashRegister> cashRegisters = cashRegisterRepository.findOneByUserIdAndStatutAndAndBeginTime(
            user.getId(),
            CashRegisterStatut.OPEN,
            LocalDateTime.of(LocalDate.now(), LocalTime.of(0, 0, 0, 0)),
            LocalDateTime.now()
        );*/
        return cashRegisterRepository.findOneByUserIdAndStatut(user.getId(), CashRegisterStatut.OPEN);
        /* if (!cashRegisters.isEmpty()) {
            return cashRegisters.stream().max(Comparator.comparing(CashRegister::getCreated));
        }*/
        //  return Optional.empty();
    }

    @Override
    public CashRegister getLastOpiningUserCashRegisterByUser(AppUser user) {
        return getOpiningCashRegisterByUser(user).orElse(null);
    }

    @Override
    public CashRegister openCashRegister(AppUser user, Integer cashFundId) {
        CashRegister cashRegister = create(user);
        cashRegister.setCashFund(this.cashFundService.findById(cashFundId));
        this.cashRegisterRepository.save(cashRegister);
        this.cashFundService.updateCashFund(cashRegister.getCashFund(), cashRegister);
        return cashRegister;
    }

    @Override
    public Optional<CashRegisterDTO> openCashRegister(int cashFundAmount) throws NonClosedCashRegisterException {
        if (this.hasOpenCashRegister()) {
            throw new NonClosedCashRegisterException();
        }
        var user = this.userService.getUser();
        CashRegister cashRegister = create(user);
        CashFund cashFund = this.cashFundService.initCashFund(cashFundAmount, user);
        cashRegister.setCashFund(cashFund);
        cashFund.setCashRegister(cashRegister);
        cashFund.setStatut(CashFundStatut.VALIDETED);
        this.cashFundService.save(cashFund);
        return Optional.of(this.cashRegisterRepository.save(cashRegister)).map(CashRegisterDTO::new);
    }

    @Override
    public CashRegister openCashRegister(AppUser user, AppUser cashRegisterOwner)
            throws CashRegisterException, NonClosedCashRegisterException {
        AppConfiguration appConfiguration = this.appConfigurationService
                .findOneById(EntityConstant.APP_CASH_FUND)
                .orElse(null);
        if (Objects.nonNull(appConfiguration)
                && Integer.parseInt(appConfiguration.getValue().trim()) == 1) {
            if (this.hasOpenCashRegister()) {
                throw new NonClosedCashRegisterException();
            }
            CashRegister cashRegister = create(cashRegisterOwner);
            CashFund cashFund = this.cashFundService.allocateCashFund(
                    convertInteger(appConfiguration.getOtherValue()), CashFundType.AUTO, cashRegisterOwner, user);
            cashFund.setCashRegister(cashRegister);
            cashFund.setStatut(CashFundStatut.VALIDETED);
            cashRegister.setCashFund(cashFund);
            this.cashRegisterRepository.save(cashRegister);
            this.cashFundService.updateCashFund(cashFund, cashRegister);
            return cashRegister;
        }
        throw new CashRegisterException();
    }

    @Override
    public boolean checkAutomaticFundAllocation() {
        AppConfiguration appConfiguration = this.appConfigurationService
                .findOneById(EntityConstant.APP_CASH_FUND)
                .orElse(null);
        if (appConfiguration == null) {
            return false;
        } else {
            try {
                return Integer.parseInt(appConfiguration.getValue().trim()) == 1;
            } catch (Exception e) {
                return false;
            }
        }
    }

    @Override
    public void checkIfCashRegisterIsOpen(AppUser user, AppUser admin) throws CashRegisterException {
        try {
            this.getOpiningCashRegisterByUser(user);
        } catch (CashRegisterException e) {
            if (this.checkAutomaticFundAllocation()) {
                this.openCashRegister(admin, user);
            } else {
                throw new CashRegisterException();
            }
        }
    }

    @Override
    public CashRegister getCashRegisterById(Integer id) {
        return this.cashRegisterRepository.getReferenceById(id);
    }

    @Override
    public Optional<CashRegisterDTO> findOne(Integer id) {
        return Optional.of(this.cashRegisterRepository.getReferenceById(id)).map(this::versDto);
    }

    /**
     * La caisse de l'utilisateur connecté : celle qu'il a ouverte, sinon la dernière qu'il a fermée. C'est la
     * même lecture que la liste des caisses ({@link #fetchCashRegisters}) : mêmes montants, même écart.
     */
    @Override
    @Transactional(readOnly = true)
    public Optional<CashRegisterDTO> findCaisseCourante() {
        Integer userId = userService.getUser().getId();
        return this.cashRegisterRepository
                .findAll(
                        this.cashRegisterRepository
                                .specialisation(userId)
                                .and(this.cashRegisterRepository.specialisation(
                                        Set.of(CashRegisterStatut.OPEN, CashRegisterStatut.PENDING))),
                        PageRequest.of(0, 1, Sort.by(Sort.Direction.DESC, "beginTime")))
                .stream()
                .findFirst()
                .or(() -> this.cashRegisterRepository
                        .findAll(
                                this.cashRegisterRepository
                                        .specialisation(userId)
                                        .and(this.cashRegisterRepository.specialisation(
                                                Set.of(CashRegisterStatut.CLOSED, CashRegisterStatut.VALIDATED))),
                                PageRequest.of(0, 1, Sort.by(Sort.Direction.DESC, "endTime")))
                        .stream()
                        .findFirst())
                .map(this::versDto);
    }

    /**
     * Une caisse fermée porte son détail, posé à la clôture. Une caisse ouverte n'en a pas encore : il est
     * calculé à la volée, par les mêmes requêtes que la clôture, sans être enregistré. Sans cela, ses espèces se
     * lisaient à 0 jusqu'à la fermeture.
     */
    private CashRegisterDTO versDto(CashRegister cashRegister) {
        boolean ouverte = cashRegister.getStatut() == CashRegisterStatut.OPEN
                || cashRegister.getStatut() == CashRegisterStatut.PENDING;
        return ouverte
                ? new CashRegisterDTO(cashRegister, calculerDetail(cashRegister))
                : new CashRegisterDTO(cashRegister);
    }

    /** Le détail d'une caisse, par type de mouvement et mode de paiement, non rattaché à la caisse. */
    private List<CashRegisterItem> calculerDetail(CashRegister cashRegister) {
        List<CashRegisterItem> detail = new ArrayList<>();
        buildSaleItems(cashRegister, detail);
        buildTransactions(cashRegister, detail);
        return detail;
    }

    private void buildSaleItems(CashRegister cashRegister, List<CashRegisterItem> detail) {
        List<CashRegisterVenteSpecialisation> salesData = this.cashRegisterRepository.findCashRegisterSalesDataById(
                cashRegister.getId(), Set.of(CategorieChiffreAffaire.CA.name()), Set.of(SalesStatut.CLOSED.name()));

        salesData.stream()
                .collect(Collectors.groupingBy(CashRegisterVenteSpecialisation::getTypeVente))
                .forEach((typeFinancialTransaction, data) ->
                        detail.addAll(regrouperParMode(data, typeFinancialTransaction)));
    }

    /**
     * Mouvements de caisse autres que les ventes : règlements différés, règlements de factures,
     * entrées et sorties, règlements fournisseurs.
     *
     * <p>Le dernier paramètre est une liste d'<strong>exclusion</strong> ({@code dtype NOT IN}).
     * Seules les ventes en sortent, parce que {@link #buildSaleItems} les a déjà posées et qu'on
     * les compterait deux fois. {@code PaymentFournisseur} y figurait aussi : un règlement
     * fournisseur passé par la caisse n'atteignait donc jamais le ticket Z, et la branche
     * {@code REGLMENT_FOURNISSEUR} du {@code switch} ci-dessous était inatteignable. Réglé en
     * espèces, c'était une sortie de tiroir que le détail n'expliquait pas.
     */
    private void buildTransactions(CashRegister cashRegister, List<CashRegisterItem> detail) {
        List<CashRegisterTransactionSpecialisation> mvtData = this.cashRegisterRepository.findCashRegisterMvtDataById(
                cashRegister.getId(),
                Set.of(CategorieChiffreAffaire.CA.name()),
                Set.of(PaymentType.SalePayment.name()));
        mvtData.stream()
                .collect(Collectors.groupingBy(CashRegisterTransactionSpecialisation::getTypeFinancialTransaction))
                .forEach((typeTransaction, data) -> {
                    TypeFinancialTransaction typeFinancialTransaction = switch (typeTransaction) {
                        case CREDIT_SALE, CASH_SALE, VENTES_DEPOTS, CAUTION -> null;
                        case REGLEMENT_DIFFERE -> TypeFinancialTransaction.REGLEMENT_DIFFERE;
                        case REGLEMENT_TIERS_PAYANT -> TypeFinancialTransaction.REGLEMENT_TIERS_PAYANT;
                        case SORTIE_CAISSE -> TypeFinancialTransaction.SORTIE_CAISSE;
                        case ENTREE_CAISSE -> TypeFinancialTransaction.ENTREE_CAISSE;
                        case FONDS_CAISSE -> TypeFinancialTransaction.FONDS_CAISSE;
                        case REGLMENT_FOURNISSEUR -> TypeFinancialTransaction.REGLMENT_FOURNISSEUR;
                    };
                    detail.addAll(regrouperParMode(data, typeFinancialTransaction));
                });
    }

    private List<CashRegisterItem> regrouperParMode(
            List<? extends CashRegisterSpecialisation> data, TypeFinancialTransaction typeFinancialTransaction) {
        return data.stream()
                .collect(Collectors.groupingBy(CashRegisterSpecialisation::getPaymentModeCode))
                .entrySet()
                .stream()
                .map(parMode -> new CashRegisterItem()
                        .setTypeFinancialTransaction(typeFinancialTransaction)
                        .setPaymentMode(modePaiement(parMode.getValue().getFirst()))
                        .setAmount(parMode.getValue().stream()
                                .map(CashRegisterSpecialisation::getPaidAmount)
                                .reduce(new BigDecimal(0), BigDecimal::add)
                                .longValue()))
                .toList();
    }

    @Override
    public void buildCashRegisterItems(CashRegister cashRegister) {
        calculerDetail(cashRegister).forEach(ligne -> {
            ligne.setCashRegister(cashRegister);
            cashRegister.getCashRegisterItems().add(ligne);
        });
    }

    @Override
    public Page<CashRegisterDTO> fetchCashRegisters(
            FetchCashRegisterParams fetchCashRegisterParams, Pageable pageable) {
        return loadCashRegisters(fetchCashRegisterParams, pageable).map(this::versDto);
    }

    @Override
    public void save(CashRegister cashRegister) {
        this.cashRegisterRepository.save(cashRegister);
    }

    @Override
    public List<CashRegisterDTO> getConnectedUserNonClosedCashRegisters() {
        Specification<CashRegister> cashRegisterSpecification =
                this.cashRegisterRepository.specialisation(Set.of(CashRegisterStatut.OPEN, CashRegisterStatut.PENDING));

        cashRegisterSpecification = cashRegisterSpecification.and(
                this.cashRegisterRepository.specialisation(userService.getUser().getId()));

        return this.cashRegisterRepository.findAll(cashRegisterSpecification).stream()
                .sorted(Comparator.comparing(CashRegister::getCreated).reversed())
                .map(this::versDto)
                .collect(Collectors.toList());
    }

    @Override
    public int getCanceledAmount(CashRegister cashRegister) {
        return this.cashRegisterRepository
                .findCashRegisterSalesDataById(
                        cashRegister.getId(),
                        Set.of(CategorieChiffreAffaire.CA.name()),
                        Set.of(SalesStatut.CANCELED.name()))
                .stream()
                .map(CashRegisterVenteSpecialisation::getPaidAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .intValue();
    }

    @Override
    public boolean hasOpenCashRegister() {
        return this.cashRegisterRepository.existsByUserIdAndStatut(
                userService.getUser().getId(), CashRegisterStatut.OPEN);
    }

    /**
     * Magasin choisi par l'ecran, INTERSECTE avec la portee de lecture. Un magasin demande hors
     * portee ne restreint pas : il ne doit pas non plus ouvrir. L'intersection donne alors le vide,
     * et la liste est vide — ce qui est la bonne reponse.
     */
    private Set<Integer> restreindreALaPortee(Integer magasinId) {
        Set<Integer> portee = porteeMagasinService.resoudreLaPorteeDeSupervision();
        if (magasinId == null) {
            return portee;
        }
        return portee.contains(magasinId) ? Set.of(magasinId) : Set.of();
    }

    private Page<CashRegister> loadCashRegisters(FetchCashRegisterParams fetchCashRegisterParams, Pageable pageable) {
        // Cloisonnement : on ne voit que les caisses des magasins qu'on a le droit de lire. Sans le
        // droit de supervision, la portee se limite a son propre magasin.
        Specification<CashRegister> cashRegisterSpecification = this.cashRegisterRepository
                .specialisationMagasins(restreindreALaPortee(fetchCashRegisterParams.magasinId()))
                .and(this.cashRegisterRepository.specialisation(fetchCashRegisterParams.statuts()));
        if (Objects.nonNull(fetchCashRegisterParams.userId())) {
            cashRegisterSpecification = cashRegisterSpecification.and(
                    this.cashRegisterRepository.specialisation(fetchCashRegisterParams.userId()));
        }
        if (Objects.nonNull(fetchCashRegisterParams.fromDate()) && Objects.nonNull(fetchCashRegisterParams.toDate())) {
            var fromDate = LocalDateTime.of(fetchCashRegisterParams.fromDate(), LocalTime.MIN);
            var toDate = LocalDateTime.of(fetchCashRegisterParams.toDate(), LocalTime.MAX);
            cashRegisterSpecification =
                    cashRegisterSpecification.and(this.cashRegisterRepository.specialisation(fromDate, toDate));
        }
        if (StringUtils.hasLength(fetchCashRegisterParams.beginTime())) {
            LocalDateTime begin = DateUtil.fromString(fetchCashRegisterParams.beginTime());
            cashRegisterSpecification =
                    cashRegisterSpecification.and(this.cashRegisterRepository.specialisationBeginTime(begin));

            if (StringUtils.hasLength(fetchCashRegisterParams.endTime())) {
                LocalDateTime end = DateUtil.fromString(fetchCashRegisterParams.endTime());
                cashRegisterSpecification =
                        cashRegisterSpecification.and(this.cashRegisterRepository.specialisationEndTime(end));
            } else {
                cashRegisterSpecification = cashRegisterSpecification.and(
                        this.cashRegisterRepository.specialisationEndTime(LocalDateTime.now()));
            }
        }
        return this.cashRegisterRepository.findAll(cashRegisterSpecification, pageable);
    }

    /** Le mode tel que la requête le décrit : la clôture n'en garde que le code, la caisse ouverte en lit le groupe. */
    private static PaymentMode modePaiement(CashRegisterSpecialisation ligne) {
        PaymentMode mode = new PaymentMode().code(ligne.getPaymentModeCode());
        mode.setLibelle(ligne.getPaymentModeLibelle());
        if (ligne.getPaymentGroup() != null) {
            mode.setGroup(PaymentGroup.valueOf(ligne.getPaymentGroup()));
        }
        return mode;
    }

    private CashRegister create(AppUser user) {
        CashRegister cashRegister = new CashRegister();
        cashRegister.setBeginTime(LocalDateTime.now());
        cashRegister.setCreated(cashRegister.getBeginTime());
        cashRegister.setUpdated(cashRegister.getCreated());
        cashRegister.setInitAmount(0L);
        cashRegister.setUser(user);
        // Fige a l'ouverture : une caisse ne se reaffecte pas.
        cashRegister.setMagasin(user.getMagasin());
        cashRegister.setStatut(CashRegisterStatut.OPEN);
        return cashRegister;
    }

    private Integer convertInteger(String value) {
        if (!StringUtils.hasLength(value)) {
            return 0;
        }
        try {
            return Integer.valueOf(value.trim());
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    @Override
    public CashRegister getCashRegister() {
        var user = userService.getUser();
        CashRegister cashRegister = this.getLastOpiningUserCashRegisterByUser(user);
        if (Objects.isNull(cashRegister)) {
            cashRegister = this.openCashRegister(user, user);
        }
        return cashRegister;
    }
}
