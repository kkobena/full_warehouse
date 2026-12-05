package com.kobe.warehouse.service.scheduler;

import com.kobe.warehouse.domain.SaleId;
import com.kobe.warehouse.domain.Sales;
import com.kobe.warehouse.domain.enumeration.SalesStatut;
import com.kobe.warehouse.repository.SalePaymentRepository;
import com.kobe.warehouse.repository.SalesLineRepository;
import com.kobe.warehouse.repository.SalesRepository;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Purge des ventes restées en attente et des devis échus — étape du pipeline nocturne de
 * {@code pharmaSmart-batch}.
 *
 * <ul>
 *   <li><b>Ventes en attente</b> (en cours, mises en attente, préventes) : seules celles du jour se
 *       conservent — la liste et le compteur n'en montrent pas d'autres. Celles d'un jour passé sont
 *       supprimées si elles n'ont connu aucune activité depuis {@code delaiInactivite} : le pipeline
 *       passe à 00:30, et la vente commencée à 23 h, encore en main, n'est pas arrachée au caissier.
 *       Elle part au passage suivant.</li>
 *   <li><b>Devis (proformas)</b> : supprimés trois mois après leur date.</li>
 * </ul>
 *
 * <p>La suppression est celle de l'écran ({@code deleteSalePrevente} des services de vente) :
 * paiements, lignes, puis la vente — les lignes tiers-payant suivent par cascade. Une transaction
 * par vente, indépendante de celle de l'étape : un échec n'empêche pas la purge des autres.
 */
@Component
public class PurgeVentesEnAttenteJob {

    static final Set<SalesStatut> STATUTS_EN_ATTENTE =
            EnumSet.of(SalesStatut.ACTIVE, SalesStatut.PROCESSING, SalesStatut.PENDING);
    static final int DUREE_CONSERVATION_DEVIS_MOIS = 3;

    /**
     * Délai d'inactivité, partagé avec l'app : la liste des ventes en attente montre une vente de la
     * veille tant que ce délai n'est pas écoulé, la purge la supprime ensuite.
     */
    public static final String DELAI_INACTIVITE = "${pharma-smart.ventes.purge.delai-inactivite:PT4H}";

    private static final Logger LOG = LoggerFactory.getLogger(PurgeVentesEnAttenteJob.class);

    private final SalesRepository salesRepository;
    private final SalesLineRepository salesLineRepository;
    private final SalePaymentRepository salePaymentRepository;
    private final TransactionTemplate transactionParVente;
    private final Duration delaiInactivite;

    public PurgeVentesEnAttenteJob(
            SalesRepository salesRepository,
            SalesLineRepository salesLineRepository,
            SalePaymentRepository salePaymentRepository,
            PlatformTransactionManager transactionManager,
            @Value(DELAI_INACTIVITE) Duration delaiInactivite) {
        this.salesRepository = salesRepository;
        this.salesLineRepository = salesLineRepository;
        this.salePaymentRepository = salePaymentRepository;
        this.transactionParVente = new TransactionTemplate(transactionManager);
        this.transactionParVente.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.delaiInactivite = delaiInactivite;
    }

    /** Bilan d'un passage. */
    public record BilanPurge(int ventesSupprimees, int devisSupprimes, int echecs) {}

    public BilanPurge purgerVentesEnAttente() {
        return purgerVentesEnAttente(LocalDateTime.now());
    }

    BilanPurge purgerVentesEnAttente(LocalDateTime maintenant) {
        List<SaleId> enAttente = identifiants(salesRepository.findVentesEnAttenteAPurger(
                STATUTS_EN_ATTENTE, maintenant.toLocalDate(), maintenant.minus(delaiInactivite)));
        List<SaleId> devis = identifiants(
                salesRepository.findDevisAPurger(maintenant.toLocalDate().minusMonths(DUREE_CONSERVATION_DEVIS_MOIS)));

        int[] echecs = {0};
        int ventesSupprimees = supprimerToutes(enAttente, echecs);
        int devisSupprimes = supprimerToutes(devis, echecs);
        LOG.info(
                "[PURGE-VENTES] {} vente(s) en attente et {} devis supprimé(s), {} échec(s)",
                ventesSupprimees,
                devisSupprimes,
                echecs[0]);
        return new BilanPurge(ventesSupprimees, devisSupprimes, echecs[0]);
    }

    private static List<SaleId> identifiants(List<Sales> ventes) {
        return ventes.stream().map(Sales::getId).toList();
    }

    private int supprimerToutes(List<SaleId> ids, int[] echecs) {
        int supprimees = 0;
        for (SaleId id : ids) {
            try {
                transactionParVente.executeWithoutResult(_ -> supprimer(id));
                supprimees++;
            } catch (RuntimeException e) {
                echecs[0]++;
                LOG.warn("[PURGE-VENTES] La vente {} du {} n'a pas pu être supprimée", id.getId(), id.getSaleDate(), e);
            }
        }
        return supprimees;
    }

    private void supprimer(SaleId id) {
        salesRepository.findOneWithEagerSalesLines(id.getId(), id.getSaleDate()).ifPresent(vente -> {
            salePaymentRepository.deleteAll(
                    salePaymentRepository.findAllBySaleIdAndSaleSaleDate(id.getId(), id.getSaleDate()));
            salesLineRepository.deleteAll(vente.getSalesLines());
            salesRepository.delete(vente);
        });
    }
}
