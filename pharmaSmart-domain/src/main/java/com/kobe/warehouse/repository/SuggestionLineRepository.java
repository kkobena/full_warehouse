package com.kobe.warehouse.repository;

import com.kobe.warehouse.domain.FournisseurProduit_;
import com.kobe.warehouse.domain.Produit_;
import com.kobe.warehouse.domain.SuggestionLine;
import com.kobe.warehouse.domain.SuggestionLine_;
import com.kobe.warehouse.domain.Suggestion_;
import com.kobe.warehouse.domain.enumeration.TypeSuggession;
import com.kobe.warehouse.service.dto.projection.SuggestionAggregator;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

/**
 * Spring Data repository for the SuggestionLine entity.
 */
@SuppressWarnings("unused")
@Repository
public interface SuggestionLineRepository
        extends JpaRepository<SuggestionLine, Integer>,
                JpaSpecificationExecutor<SuggestionLine>,
                SuggestionLineRepositoryCustom {
    Optional<SuggestionLine> findBySuggestionTypeSuggessionAndFournisseurProduitId(
            TypeSuggession typeSuggession, Integer fournisseurProduitId);

    boolean existsByFournisseurProduitProduitId(Integer produitId);

    int countByFournisseurProduitProduitId(Integer produitId);

    /**
     * Charge en une seule requête toutes les lignes AUTO existantes pour un ensemble
     * de fournisseurProduitId. Utilisé par suggerer() pour éliminer le N+1.
     */
    @Query(
            "SELECT l FROM SuggestionLine l WHERE l.suggestion.typeSuggession = :type AND l.fournisseurProduit.id IN :ids")
    List<SuggestionLine> findAllByTypeSuggessionAndFournisseurProduitIdIn(
            @Param("type") TypeSuggession type, @Param("ids") Collection<Integer> ids);

    /**
     * Les lignes AUTO existantes d'un seul magasin : un même produit fournisseur a une ligne par magasin
     * commandeur, et le batch SEMOIS ne doit toucher que celles du magasin qu'il traite.
     */
    @Query("SELECT l FROM SuggestionLine l WHERE l.suggestion.typeSuggession = :type"
            + " AND l.suggestion.magasin.id = :magasinId AND l.fournisseurProduit.id IN :ids")
    List<SuggestionLine> findAllByTypeSuggessionAndMagasinIdAndFournisseurProduitIdIn(
            @Param("type") TypeSuggession type,
            @Param("magasinId") Integer magasinId,
            @Param("ids") Collection<Integer> ids);

    default Specification<SuggestionLine> filterBySuggestionId(Integer suggestionId) {
        return (root, query, cb) ->
                cb.equal(root.get(SuggestionLine_.suggestion).get(Suggestion_.id), suggestionId);
    }

    default Specification<SuggestionLine> filterByProduit(String search) {
        return (root, query, cb) -> {
            String searchPattern = search.toUpperCase() + "%";
            return cb.or(
                    cb.like(
                            cb.upper(
                                    root.get(SuggestionLine_.fournisseurProduit).get(FournisseurProduit_.codeCip)),
                            searchPattern),
                    cb.like(
                            cb.upper(root.get(SuggestionLine_.fournisseurProduit)
                                    .get(FournisseurProduit_.produit)
                                    .get(Produit_.libelle)),
                            searchPattern),
                    cb.like(
                            cb.upper(
                                    root.get(SuggestionLine_.fournisseurProduit).get(FournisseurProduit_.codeEan)),
                            searchPattern),
                    cb.like(
                            cb.upper(root.get(SuggestionLine_.fournisseurProduit)
                                    .get(FournisseurProduit_.produit)
                                    .get(Produit_.codeEanLaboratoire)),
                            searchPattern));
        };
    }

    Optional<SuggestionLine> findBySuggestionIdAndFournisseurProduitProduitId(Integer suggestionId, Integer produitId);

    /**
     * Supprime les lignes AUTO/GENEREE dont le produit a été désactivé ou est de type DETAIL
     * (ne doit pas faire l'objet de suggestions de réappro).
     * Protège les lignes manuelles (quantiteModifieeManuel) et les suggestions validées.
     */
    @Modifying(flushAutomatically = true)
    @Query("""
        DELETE FROM SuggestionLine sl
        WHERE sl.fournisseurProduit.produit.status <> com.kobe.warehouse.domain.enumeration.Status.ENABLE
        """)
    int deleteAutoLinesForInactive();

    @Query(
            nativeQuery = true,
            value =
                    "SELECT COUNT(sug_line.id) AS itemsCount,SUM(sug_line.quantity*fp.prix_achat) AS montantAchat ,SUM(sug_line.quantity*fp.prix_uni) AS montantVente FROM suggestion_line sug_line JOIN fournisseur_produit fp ON fp.id=sug_line.fournisseur_produit_id WHERE sug_line.suggestion_id = ?1")
    SuggestionAggregator getSuggestionData(Integer suggestionId);
}
