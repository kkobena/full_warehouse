package com.kobe.warehouse.repository;

import com.kobe.warehouse.domain.Commande;
import com.kobe.warehouse.domain.OrderLine;
import com.kobe.warehouse.domain.OrderLineId;
import com.kobe.warehouse.domain.enumeration.OrderStatut;
import com.kobe.warehouse.service.dto.HistoriqueProduitAchats;
import com.kobe.warehouse.service.dto.HistoriqueProduitAchatsSummary;
import com.kobe.warehouse.service.dto.projection.DeliveryReceiptItemProjection;
import com.kobe.warehouse.service.dto.projection.LastDateProjection;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

/**
 * Spring Data repository for the OrderLine entity.
 */
@SuppressWarnings("unused")
@Repository
public interface OrderLineRepository extends JpaRepository<OrderLine, OrderLineId> {
    Optional<OrderLine> findFirstByFournisseurProduitIdAndCommandeIdAndCommandeOrderDate(
            Integer fournisseurProduitId, Integer commandeId, LocalDate orderDate);

    Page<OrderLine> findByCommandeIdAndCommandeOrderDate(Integer commandeId, LocalDate orderDate, Pageable pageable);

    int countByCommandeIdAndCommandeOrderDate(Integer commandeId, LocalDate orderDate);

    boolean existsByFournisseurProduitProduitId(Integer produitId);

    boolean existsByFournisseurProduitProduitIdAndCommandeOrderStatusAndCommandeOrderDateGreaterThan(
            Integer produitId, OrderStatut orderStatus, LocalDate periodeBegin);

    int countByFournisseurProduitProduitIdAndCommandeOrderStatusAndCommandeOrderDateGreaterThan(
            Integer produitId, OrderStatut orderStatus, LocalDate periodeBegin);

    List<OrderLine> findAllByCommandeIdAndCommandeOrderDate(Integer deliveryReceiptId, LocalDate orderDate);

    @Query(
            "SELECT o.fournisseurProduit.produit.libelle AS produitLibelle,o.fournisseurProduit.codeCip AS produitCip,o.id AS id,o.orderDate AS orderDate,o.quantityReceived AS quantityReceived,o.quantityRequested AS quantityRequested,o.freeQty AS freeQty,o.fournisseurProduit.produit.id AS produitId,l AS lots FROM OrderLine o LEFT JOIN o.lots l WHERE o.commande.id = ?1 AND o.commande.orderDate = ?2 AND o.orderDate >= ?2 ORDER BY  o.fournisseurProduit.produit.libelle ASC")
    List<DeliveryReceiptItemProjection> findDetailAllByCommandeIdAndCommandeOrderDate(
            Integer commandeId, LocalDate orderDate);

    @Query(
            value =
                    "SELECT MAX(o.updated_at) AS updatedAt FROM order_line o JOIN fournisseur_produit fp ON o.fournisseur_produit_id = fp.id JOIN commande d ON o.commande_id = d.id WHERE fp.produit_id = ?1 AND d.order_status=?2",
            nativeQuery = true)
    LastDateProjection findLastUpdatedAtByFournisseurProduitProduitId(Integer produitId, String receiptStatut);

    @Query(
            value =
                    "SELECT o.updated_at AS mvtDate,d.receipt_reference AS reference,o.quantity_received AS quantite,o.order_cost_amount AS prixAchat,u.first_name AS firstName,u.last_name AS lastName FROM order_line o JOIN fournisseur_produit fp ON o.fournisseur_produit_id = fp.id JOIN commande d ON o.commande_id = d.id AND o.commande_order_date=d.order_date  JOIN app_user u ON d.user_id = u.id WHERE fp.produit_id =:produitId AND d.order_status=:statut AND d.order_date BETWEEN :startDate AND :endDate AND o.order_date >= :startDate ORDER BY o.updated_at  ",
            nativeQuery = true,
            countQuery =
                    "SELECT COUNT(o.id) as orderCount  FROM order_line o JOIN fournisseur_produit fp ON o.fournisseur_produit_id = fp.id JOIN commande d ON o.commande_id = d.id AND o.commande_order_date=d.order_date  JOIN app_user u ON d.user_id = u.id WHERE fp.produit_id =:produitId AND d.order_status=:statut AND d.order_date BETWEEN :startDate AND :endDate AND o.order_date >= :startDate ORDER BY o.updated_at  ")
    Page<HistoriqueProduitAchats> getHistoriqueAchat(
            @Param("produitId") Integer produitId,
            @Param("startDate") LocalDate startDate,
            @Param("endDate") LocalDate endDate,
            @Param("statut") String statut,
            Pageable pageable);

    // List<HistoriqueProduitAchatMensuelle>
    @Query(
            value = "SELECT get_product_order_summary_monthly(:startDate, :endDate, :statut,:produitId)",
            nativeQuery = true)
    String getHistoriqueAchatMensuelle(
            @Param("startDate") LocalDate startDate,
            @Param("endDate") LocalDate endDate,
            @Param("statut") String statut,
            @Param("produitId") Integer produitId);

    @Query(
            value =
                    "SELECT coalesce(SUM(o.quantity_received),0) AS quantite,coalesce(SUM(o.order_cost_amount*o.quantity_received),0) AS montantAchat  FROM order_line o JOIN fournisseur_produit fp ON o.fournisseur_produit_id = fp.id JOIN commande d ON o.commande_id = d.id WHERE fp.produit_id =:produitId AND d.order_status=:statut AND o.order_date BETWEEN :startDate AND :endDate AND o.commande_order_date = d.order_date AND d.order_date <= :endDate",
            nativeQuery = true)
    HistoriqueProduitAchatsSummary getHistoriqueAchatSummary(
            @Param("produitId") Integer produitId,
            @Param("startDate") LocalDate startDate,
            @Param("endDate") LocalDate endDate,
            @Param("statut") String statut);

    int countByCommande(Commande commande);

    /** Le nombre de lignes de chaque bon, pour une page de bons en une requête : [id, date du bon, nombre]. */
    @Query("SELECT ol.commande.id, ol.commande.orderDate, count(ol) FROM OrderLine ol"
            + " WHERE ol.commande IN :commandes GROUP BY ol.commande.id, ol.commande.orderDate")
    List<Object[]> compterLignesParCommande(@Param("commandes") Collection<Commande> commandes);

    /**
     * Première ligne d'une commande dont un code correspond au code scanné : CIP fournisseur, EAN
     * fournisseur, EAN laboratoire ou code alternatif mémorisé dans {@code produit_code_alias} —
     * en Côte d'Ivoire le code encodé par le fabricant n'est pas celui que le grossiste a saisi.
     */
    @Query("""
        SELECT o FROM OrderLine o
        WHERE o.commande.id = :commandeId
          AND (o.fournisseurProduit.codeCip = :code
               OR o.fournisseurProduit.codeEan = :code
               OR o.fournisseurProduit.produit.codeEanLaboratoire = :code
               OR EXISTS (SELECT 1 FROM ProduitCodeAlias a
                          WHERE a.produit.id = o.fournisseurProduit.produit.id
                            AND a.code = :code))
        """)
    Optional<OrderLine> findFirstByCommandeIdAndAnyCode(
            @Param("commandeId") Integer commandeId, @Param("code") String code);

    /**
     * Retourne les quantités en attente de livraison par produit (stock virtuel — Axe 1).
     * <p>
     * Sélectionne les lignes de commandes au statut REQUESTED <b>et réellement transmises</b>
     * ({@code date_envoi IS NOT NULL}). La quantité en attente = quantité commandée - quantité
     * déjà reçue.
     * </p>
     * <p>
     * Un bon jamais transmis n'amène aucun stock : le compter ferait croire à une livraison en
     * route, sous-commander, et la rupture arriverait. Le filtre est dans la requête, pas en
     * commentaire SQL — une apostrophe à l'intérieur d'une requête native ouvre pour Spring Data
     * une chaîne qui ne se referme jamais, et le dépôt entier devient inchargeable.
     * </p>
     * <p>
     * Ce résultat est utilisé dans le calcul des suggestions de réapprovisionnement pour éviter
     * de commander à nouveau des produits déjà en cours de livraison.
     * </p>
     *
     * @param produitIds IDs des produits à interroger (batch)
     * @return Tableau de [produit_id, qty_en_attente] — seuls les produits avec qty > 0 sont retournés
     */
    @Query(value = """
        SELECT fp.produit_id                                                            AS produit_id,
               SUM(ol.quantity_requested - COALESCE(ol.quantity_received, 0))           AS qty_en_attente
        FROM order_line ol
             JOIN fournisseur_produit fp ON fp.id = ol.fournisseur_produit_id
             JOIN commande c ON c.id = ol.commande_id
                             AND c.order_date = ol.commande_order_date
        WHERE fp.produit_id IN :produitIds
          AND c.order_status = 'REQUESTED'
          AND c.date_envoi IS NOT NULL
          AND ol.quantity_requested > COALESCE(ol.quantity_received, 0)
        GROUP BY fp.produit_id
        HAVING SUM(ol.quantity_requested - COALESCE(ol.quantity_received, 0)) > 0
        """, nativeQuery = true)
    List<Object[]> findPendingQtyByProduitIds(@Param("produitIds") Collection<Integer> produitIds);

    List<OrderLine> findAllByIdInAndOrderDate(Set<Integer> ids, LocalDate orderDate);

    /**
     * Les trois indicateurs de l'état d'une liste de produits, en une requête : [produitId, nombre de lignes de
     * suggestion, nombre de lignes de commandes transmises en attente, une réception depuis {@code dateRetention}].
     * Mêmes règles que {@code countByFournisseurProduitProduitId} (suggestions),
     * {@link #countCommandesEnvoyeesEnAttente} et
     * {@link #existsByFournisseurProduitProduitIdAndCommandeOrderStatusAndCommandeOrderDateGreaterThan} (RECEIVED).
     *
     * <p>Native, non JPQL : une liste IN de taille variable oblige Hibernate à retraduire une requête JPQL en SQL à
     * chaque appel, ce qui coûtait davantage que son exécution. Tout part des références des produits, matérialisées
     * (quelques dizaines), puis les lignes de chaque référence par l'index de order_line sur fournisseur_produit_id,
     * au lieu de lire toutes les lignes des commandes du mois pour les rapprocher des produits. La borne sur la date de la ligne
     * écarte les partitions anciennes de order_line.
     */
    @Query(value = """
            WITH fp AS MATERIALIZED (SELECT id, produit_id FROM fournisseur_produit WHERE produit_id IN (:produitIds)),
                 suggestions AS (SELECT fp.produit_id, count(*) AS nombre
                                 FROM fp
                                        JOIN suggestion_line sl ON sl.fournisseur_produit_id = fp.id
                                 GROUP BY fp.produit_id),
                 -- OFFSET 0 : les lignes de chaque référence, lues par l'index de order_line. Aplati, PostgreSQL part
                 -- des commandes en cours, qu'il sous-estime (statut et date récente sont liés), et les lit toutes.
                 commandes AS (SELECT fp.produit_id,
                                      count(*) FILTER (WHERE l.order_status = 'REQUESTED'
                                                         AND l.date_envoi IS NOT NULL) AS en_attente,
                                      bool_or(l.order_status = 'RECEIVED') AS entree
                               FROM fp
                                      CROSS JOIN LATERAL (SELECT c.order_status, c.date_envoi
                                                          FROM order_line ol
                                                                 JOIN commande c ON c.id = ol.commande_id
                                                                   AND c.order_date = ol.commande_order_date
                                                          WHERE ol.fournisseur_produit_id = fp.id
                                                            AND ol.order_date > :dateRetention
                                                            AND c.order_date > :dateRetention
                                                            AND c.order_status IN ('REQUESTED', 'RECEIVED')
                                                          OFFSET 0) l
                               GROUP BY fp.produit_id)
            SELECT p.id, coalesce(s.nombre, 0), coalesce(c.en_attente, 0), coalesce(c.entree, false)
            FROM produit p
                   LEFT JOIN suggestions s ON s.produit_id = p.id
                   LEFT JOIN commandes c ON c.produit_id = p.id
            WHERE p.id IN (:produitIds)
            """, nativeQuery = true)
    List<Object[]> calculerIndicateursEtat(
            @Param("produitIds") Collection<Integer> produitIds, @Param("dateRetention") LocalDate dateRetention);

    /**
     * Commandes en attente de livraison et réellement transmises, pour un produit. Un brouillon
     * en est exclu : tant qu'il n'est pas parti, il ne doit ni éteindre la suggestion du produit
     * ni passer pour une livraison à venir.
     */
    @Query("""
        SELECT COUNT(ol)
        FROM OrderLine ol JOIN ol.commande c
        WHERE ol.fournisseurProduit.produit.id = :produitId
          AND c.orderStatus = com.kobe.warehouse.domain.enumeration.OrderStatut.REQUESTED
          AND c.orderDate > :dateRetention
          AND ol.orderDate > :dateRetention
          AND c.dateEnvoi IS NOT NULL
        """)
    int countCommandesEnvoyeesEnAttente(
            @Param("produitId") Integer produitId, @Param("dateRetention") LocalDate dateRetention);

    /**
     * Variante batch pour {@code EtatProduitService.canSuggere} : retourne, parmi les produits
     * donnés, ceux ayant au moins une commande dans l'un des statuts demandés depuis la date de
     * rétention. Un seul appel SQL pour toute la liste (élimine le N+1 du batch SEMOIS).
     *
     * @param produitIds    IDs des produits à interroger
     * @param statuts       Statuts de commande à considérer (ex: REQUESTED, RECEIVED)
     * @param dateRetention Borne basse exclusive sur la date de commande
     * @return IDs des produits ayant une commande correspondante
     */
    @Query("""
        SELECT DISTINCT ol.fournisseurProduit.produit.id
        FROM OrderLine ol JOIN ol.commande c
        WHERE ol.fournisseurProduit.produit.id IN :produitIds
          AND c.orderStatus IN :statuts
          AND c.orderDate > :dateRetention
          AND ol.orderDate > :dateRetention
          AND (c.dateEnvoi IS NOT NULL
               OR c.orderStatus <> com.kobe.warehouse.domain.enumeration.OrderStatut.REQUESTED)
        """)
    Set<Integer> findProduitIdsWithCommandes(
            @Param("produitIds") Collection<Integer> produitIds,
            @Param("statuts") Collection<OrderStatut> statuts,
            @Param("dateRetention") LocalDate dateRetention);
}
