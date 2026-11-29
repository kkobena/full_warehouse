package com.kobe.warehouse.repository;

import com.kobe.warehouse.domain.AppUser_;
import com.kobe.warehouse.domain.CashRegister;
import com.kobe.warehouse.domain.CashRegister_;
import com.kobe.warehouse.domain.Magasin_;
import com.kobe.warehouse.domain.enumeration.CashRegisterStatut;
import com.kobe.warehouse.service.cash_register.dto.CashRegisterTransactionSpecialisation;
import com.kobe.warehouse.service.cash_register.dto.CashRegisterVenteSpecialisation;
import jakarta.persistence.criteria.CriteriaBuilder.In;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface CashRegisterRepository
        extends JpaRepository<CashRegister, Integer>, JpaSpecificationExecutor<CashRegister> {

    Optional<CashRegister> findOneByUserIdAndStatut(Integer id, CashRegisterStatut statut);

    boolean existsByUserIdAndStatut(Integer id, CashRegisterStatut statut);

    @Query(
            "SELECT o FROM CashRegister  o WHERE  o.user.id=:userId AND o.statut=:statut AND o.beginTime BETWEEN :beginDate  AND :toDay ")
    List<CashRegister> findOneByUserIdAndStatutAndAndBeginTime(
            @Param("userId") Integer id,
            @Param("statut") CashRegisterStatut statut,
            @Param("beginDate") LocalDateTime beginDate,
            @Param("toDay") LocalDateTime now);

    /**
     * Paiements des ventes d'une caisse, par mode et par type de transaction.
     */
    @Query(
            value =
                    "SELECT SUM(p.paid_amount) as paidAmount,SUM(p.reel_amount) as reelAmount,p.payment_mode_code as paymentModeCode,md.libelle as paymentModeLibelle,p.type_transaction AS typeTransaction"
                            + " FROM payment_transaction p"
                            + " JOIN sales s ON s.id = p.sale_id AND s.sale_date = p.sale_date"
                            + " JOIN payment_mode md ON p.payment_mode_code = md.code"
                            + " WHERE p.cash_register_id = :cashRegisterId AND p.sale_id IS NOT NULL"
                            + " AND s.ca IN (:categorieChiffreAffaires) AND s.cash_register_id = :cashRegisterId"
                            + " AND s.statut IN (:statuts)"
                            + " GROUP BY p.payment_mode_code, md.libelle, p.type_transaction",
            nativeQuery = true)
    List<CashRegisterVenteSpecialisation> findCashRegisterSalesDataById(
            @Param("cashRegisterId") Integer cashRegisterId,
            @Param("categorieChiffreAffaires") Set<String> categorieChiffreAffaires,
            @Param("statuts") Set<String> statuts);

    @Query(
            value =
                    "SELECT SUM(p.paid_amount) as paidAmount,SUM(p.reel_amount) as reelAmount,p.payment_mode_code as paymentModeCode,md.libelle as paymentModeLibelle,p.type_transaction  AS typeTransaction FROM payment_transaction p JOIN cash_register cr on cr.id = p.cash_register_id"
                            + " JOIN payment_mode md ON p.payment_mode_code = md.code  WHERE p.dtype NOT IN(:transactionTypes) AND cr.id=:cashRegisterId AND  p.categorie_ca IN (:categorieChiffreAffaires) GROUP BY p.payment_mode_code,md.libelle,p.type_transaction",
            nativeQuery = true)
    List<CashRegisterTransactionSpecialisation> findCashRegisterMvtDataById(
            @Param("cashRegisterId") Integer cashRegisterId,
            @Param("categorieChiffreAffaires") Set<String> categorieChiffreAffaires,
            @Param("transactionTypes") Set<String> transactionTypes);

    // ── Requêtes dashboard préparateur ───────────────────────────────────────

    /**
     * Retourne [id, init_amount, begin_time, statut, end_time] de la caisse ouverte aujourd'hui
     * pour l'utilisateur connecté (login).
     */
    @Query(value = """
        SELECT cr.id, cr.init_amount, cr.begin_time, cr.statut, cr.end_time
        FROM cash_register cr
        INNER JOIN app_user u ON cr.user_id = u.id
        WHERE u.login = :login
          AND DATE(cr.begin_time) = CURRENT_DATE
        ORDER BY cr.begin_time DESC
        LIMIT 1
        """, nativeQuery = true)
    List<Object[]> findCurrentByUserLogin(@Param("login") String login);

    /**
     * Retourne le end_time de la dernière session fermée de l'utilisateur.
     */
    @Query(value = """
        SELECT cr.end_time
        FROM cash_register cr
        INNER JOIN app_user u ON cr.user_id = u.id
        WHERE u.login = :login
          AND cr.statut IN ('CLOSED', 'VALIDATED')
        ORDER BY cr.end_time DESC
        LIMIT 1
        """, nativeQuery = true)
    List<Object> findLastClosedTimeByUserLogin(@Param("login") String login);

    /**
     * Retourne l'id de la caisse ouverte aujourd'hui pour l'utilisateur connecté.
     */
    @Query(value = """
        SELECT cr.id
        FROM cash_register cr
        INNER JOIN app_user u ON cr.user_id = u.id
        WHERE u.login = :login
          AND DATE(cr.begin_time) = CURRENT_DATE
        ORDER BY cr.begin_time DESC
        LIMIT 1
        """, nativeQuery = true)
    List<Object> findCurrentIdByUserLogin(@Param("login") String login);

    default Specification<CashRegister> specialisation(Integer userId) {
        return (root, _, cb) -> cb.equal(root.get(CashRegister_.user).get(AppUser_.id), userId);
    }

    /**
     * Restreint aux magasins de la portée de lecture. Une caisse porte son magasin depuis V2.1.51 ;
     * le déduire de l'utilisateur aurait suivi ses réaffectations et réécrit l'historique.
     */
    default Specification<CashRegister> specialisationMagasins(Set<Integer> magasinIds) {
        return (root, _, _) -> root.get(CashRegister_.magasin).get(Magasin_.id).in(magasinIds);
    }

    default Specification<CashRegister> specialisation(Set<CashRegisterStatut> statuts) {
        return (root, _, cb) -> {
            In<CashRegisterStatut> cashRegisterIn = cb.in(root.get(CashRegister_.statut));
            statuts.forEach(cashRegisterIn::value);
            return cashRegisterIn;
        };
    }

    default Specification<CashRegister> specialisation(LocalDateTime fromDate, LocalDateTime toDate) {
        return (root, _, cb) -> cb.between(root.get(CashRegister_.created), fromDate, toDate);
    }

    default Specification<CashRegister> specialisationBeginTime(LocalDateTime beginTime) {
        return (root, _, cb) -> cb.equal(root.get(CashRegister_.beginTime), beginTime);
    }

    default Specification<CashRegister> specialisationEndTime(LocalDateTime endTime) {
        return (root, _, cb) -> cb.equal(root.get(CashRegister_.endTime), endTime);
    }
}
