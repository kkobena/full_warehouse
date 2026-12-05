package com.kobe.warehouse.service.cash_register.dto;

import com.kobe.warehouse.domain.AppUser;
import com.kobe.warehouse.domain.CashFund;
import com.kobe.warehouse.domain.CashRegister;
import com.kobe.warehouse.domain.CashRegisterItem;
import com.kobe.warehouse.domain.PaymentMode;
import com.kobe.warehouse.domain.Ticketing;
import com.kobe.warehouse.domain.enumeration.CashRegisterStatut;
import com.kobe.warehouse.domain.enumeration.CategorieTransaction;
import com.kobe.warehouse.domain.enumeration.PaymentGroup;
import com.kobe.warehouse.domain.enumeration.TypeFinancialTransaction;
import com.kobe.warehouse.service.dto.UserDTO;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

public class CashRegisterDTO {

    private List<CashRegisterItemDTO> cashRegisterItems = new ArrayList<>();
    private TicketingDTO ticketing;
    private Integer id;
    private UserDTO user;
    private Long initAmount;
    private Long finalAmount;
    private LocalDateTime beginTime;
    private LocalDateTime endTime;
    private LocalDateTime created;
    private LocalDateTime updated;
    private CashRegisterStatut statut;
    private int cashFund;
    private UserDTO updatedUser;
    private long estimateAmount;
    /** Magasin où la caisse a été ouverte. La colonne n'a de sens qu'en supervision. */
    private String magasin;

    private long cashAmount;
    private long mobileAmount;
    private Integer gap;
    private int canceledAmount;

    public CashRegisterDTO(CashRegister cashRegister) {
        this(cashRegister, cashRegister.getCashRegisterItems());
    }

    /**
     * @param detail le détail de la caisse par type de mouvement et mode : celui posé à la clôture, ou, pour une
     *     caisse encore ouverte, celui que le service calcule à la volée
     */
    public CashRegisterDTO(CashRegister cashRegister, List<CashRegisterItem> detail) {
        this.id = cashRegister.getId();
        this.user = new UserDTO(cashRegister.getUser());
        this.initAmount = cashRegister.getInitAmount();
        this.finalAmount = cashRegister.getFinalAmount();
        this.beginTime = cashRegister.getBeginTime();
        this.endTime = cashRegister.getEndTime();
        this.created = cashRegister.getCreated();
        this.updated = cashRegister.getUpdated();
        this.statut = cashRegister.getStatut();
        this.magasin = cashRegister.getMagasin() == null
                ? null
                : cashRegister.getMagasin().getName();
        if (Objects.nonNull(cashRegister.getCanceledAmount())) {
            this.canceledAmount = cashRegister.getCanceledAmount();
        }

        CashFund fund = cashRegister.getCashFund();
        if (Objects.nonNull(fund)) {
            this.cashFund = fund.getAmount();
        }
        AppUser updatedU = cashRegister.getUpdatedUser();
        if (Objects.nonNull(updatedU)) {
            this.updatedUser = new UserDTO(updatedU);
        }
        buildItems(detail);
        Ticketing ticket = cashRegister.getTicketing();
        if (Objects.nonNull(ticket)) {
            this.ticketing = new TicketingDTO(
                    ticket.getId(),
                    cashRegister.getId(),
                    ticket.getNumberOf10Thousand(),
                    ticket.getNumberOf5Thousand(),
                    ticket.getNumberOf2Thousand(),
                    ticket.getNumberOf1Thousand(),
                    ticket.getNumberOf500Hundred(),
                    ticket.getNumberOf200Hundred(),
                    ticket.getNumberOf100Hundred(),
                    ticket.getNumberOf50(),
                    ticket.getNumberOf25(),
                    ticket.getNumberOf10(),
                    ticket.getNumberOf5(),
                    ticket.getNumberOf1(),
                    ticket.getOtherAmount(),
                    ticket.getTotalAmount());
            // Le billetage compte le tiroir : le fond d'ouverture et les espèces, rien d'autre. Le comparer au
            // total de tous les modes (carte, mobile, virement…) annonçait un manquant à chaque vente par carte,
            // et un excédent du montant du fond à chaque caisse où rien ne s'était passé.
            this.gap = (int) (ticket.getTotalAmount() - getEspecesAttendues());
        }
        this.cashRegisterItems = detail.stream().map(CashRegisterItemDTO::new).toList();
    }

    public List<CashRegisterItemDTO> getCashRegisterItems() {
        return cashRegisterItems;
    }

    public CashRegisterDTO setCashRegisterItems(List<CashRegisterItemDTO> cashRegisterItems) {
        this.cashRegisterItems = cashRegisterItems;
        return this;
    }

    public Long getMobileAmount() {
        return mobileAmount;
    }

    public CashRegisterDTO setMobileAmount(Long mobileAmount) {
        this.mobileAmount = mobileAmount;
        return this;
    }

    public TicketingDTO getTicketing() {
        return ticketing;
    }

    public CashRegisterDTO setTicketing(TicketingDTO ticketing) {
        this.ticketing = ticketing;
        return this;
    }

    public Integer getId() {
        return id;
    }

    public CashRegisterDTO setId(Integer id) {
        this.id = id;
        return this;
    }

    public UserDTO getUser() {
        return user;
    }

    public CashRegisterDTO setUser(UserDTO user) {
        this.user = user;
        return this;
    }

    public Long getInitAmount() {
        return initAmount;
    }

    public CashRegisterDTO setInitAmount(Long initAmount) {
        this.initAmount = initAmount;
        return this;
    }

    public Long getFinalAmount() {
        return finalAmount;
    }

    public CashRegisterDTO setFinalAmount(Long finalAmount) {
        this.finalAmount = finalAmount;
        return this;
    }

    public LocalDateTime getBeginTime() {
        return beginTime;
    }

    public CashRegisterDTO setBeginTime(LocalDateTime beginTime) {
        this.beginTime = beginTime;
        return this;
    }

    public LocalDateTime getEndTime() {
        return endTime;
    }

    public CashRegisterDTO setEndTime(LocalDateTime endTime) {
        this.endTime = endTime;
        return this;
    }

    public LocalDateTime getCreated() {
        return created;
    }

    public CashRegisterDTO setCreated(LocalDateTime created) {
        this.created = created;
        return this;
    }

    public LocalDateTime getUpdated() {
        return updated;
    }

    public CashRegisterDTO setUpdated(LocalDateTime updated) {
        this.updated = updated;
        return this;
    }

    public CashRegisterStatut getStatut() {
        return statut;
    }

    public CashRegisterDTO setStatut(CashRegisterStatut statut) {
        this.statut = statut;
        return this;
    }

    public int getCashFund() {
        return cashFund;
    }

    public CashRegisterDTO setCashFund(int cashFund) {
        this.cashFund = cashFund;
        return this;
    }

    public UserDTO getUpdatedUser() {
        return updatedUser;
    }

    public CashRegisterDTO setUpdatedUser(UserDTO updatedUser) {
        this.updatedUser = updatedUser;
        return this;
    }

    public long getEstimateAmount() {
        return estimateAmount;
    }

    public CashRegisterDTO setEstimateAmount(long estimateAmount) {
        this.estimateAmount = estimateAmount;
        return this;
    }

    public long getCashAmount() {
        return cashAmount;
    }

    public CashRegisterDTO setCashAmount(long cashAmount) {
        this.cashAmount = cashAmount;
        return this;
    }

    /** Ce que le tiroir doit contenir : le fond d'ouverture plus les espèces nettes de la session. */
    public long getEspecesAttendues() {
        return cashFund + cashAmount;
    }

    public Integer getGap() {
        return gap;
    }

    public CashRegisterDTO setGap(Integer gap) {
        this.gap = gap;
        return this;
    }

    public int getCanceledAmount() {
        return canceledAmount;
    }

    public CashRegisterDTO setCanceledAmount(int canceledAmount) {
        this.canceledAmount = canceledAmount;
        return this;
    }

    /**
     * Cumule les lignes du détail pour obtenir le montant théorique de la caisse.
     *
     * <p>Le montant d'une ligne est <strong>toujours positif</strong> : c'est son type qui dit le
     * sens, par sa {@link CategorieTransaction}. Une sortie de caisse et un règlement fournisseur
     * sont des dépenses — les additionner au lieu de les retrancher fait doubler l'erreur, puisque
     * {@code gap} compare ensuite ce théorique au billetage : une sortie de 5 000 creusait un
     * écart apparent de 10 000, et c'est cet écart que le pharmacien cherche à expliquer.
     */
    private void buildItems(List<CashRegisterItem> detail) {
        detail.forEach(cashRegisterItem -> {
            PaymentMode paymentMode = cashRegisterItem.getPaymentMode();
            this.cashRegisterItems.add(new CashRegisterItemDTO(cashRegisterItem));
            long amount = signe(cashRegisterItem.getTypeFinancialTransaction())
                    * Objects.requireNonNullElse(cashRegisterItem.getAmount(), 0L);
            this.estimateAmount += amount;
            PaymentGroup paymentGroup = paymentMode.getGroup();
            if (paymentGroup == PaymentGroup.MOBILE) {
                this.mobileAmount += amount;
            }
            if (paymentGroup == PaymentGroup.CASH) {
                this.cashAmount += amount;
            }
        });
    }

    /** Une dépense retranche, tout le reste ajoute. Un type absent est traité comme une recette. */
    static long signe(TypeFinancialTransaction type) {
        return type != null && type.getCategorieTransaction() == CategorieTransaction.SORTIE_CAISSE ? -1L : 1L;
    }

    public String getMagasin() {
        return magasin;
    }

    public CashRegisterDTO setMagasin(String magasin) {
        this.magasin = magasin;
        return this;
    }
}
