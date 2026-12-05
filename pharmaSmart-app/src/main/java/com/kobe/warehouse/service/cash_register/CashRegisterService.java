package com.kobe.warehouse.service.cash_register;

import com.kobe.warehouse.domain.AppUser;
import com.kobe.warehouse.domain.CashRegister;
import com.kobe.warehouse.service.cash_register.dto.CashRegisterDTO;
import com.kobe.warehouse.service.cash_register.dto.FetchCashRegisterParams;
import com.kobe.warehouse.service.cash_register.dto.TypeVente;
import com.kobe.warehouse.service.errors.CashRegisterException;
import com.kobe.warehouse.service.errors.NonClosedCashRegisterException;
import java.util.List;
import java.util.Optional;
import java.util.stream.Stream;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

public interface CashRegisterService {
    Optional<CashRegister> getOpiningCashRegisterByUser(AppUser user);

    CashRegister getLastOpiningUserCashRegisterByUser(AppUser user);

    CashRegister openCashRegister(AppUser user, Integer cashFundId);

    Optional<CashRegisterDTO> openCashRegister(int cashFundAmount) throws NonClosedCashRegisterException;

    CashRegister openCashRegister(AppUser user, AppUser cashRegisterOwner)
            throws CashRegisterException, NonClosedCashRegisterException;

    boolean checkAutomaticFundAllocation();

    void checkIfCashRegisterIsOpen(AppUser user, AppUser admin) throws CashRegisterException;

    CashRegister getCashRegisterById(Integer id);

    Optional<CashRegisterDTO> findOne(Integer id);

    /** La caisse de l'utilisateur connecté : ouverte, sinon la dernière fermée. */
    Optional<CashRegisterDTO> findCaisseCourante();

    void buildCashRegisterItems(CashRegister cashRegister);

    Page<CashRegisterDTO> fetchCashRegisters(FetchCashRegisterParams fetchCashRegisterParams, Pageable pageable);

    void save(CashRegister cashRegister);

    List<CashRegisterDTO> getConnectedUserNonClosedCashRegisters();

    default TypeVente getTypeVenteFromLibelle(String type) {
        return Stream.of(TypeVente.values())
                .filter(typeVente -> typeVente.getValue().equals(type))
                .findFirst()
                .orElseThrow();
    }

    int getCanceledAmount(CashRegister cashRegister);

    boolean hasOpenCashRegister();

    CashRegister getCashRegister();
}
