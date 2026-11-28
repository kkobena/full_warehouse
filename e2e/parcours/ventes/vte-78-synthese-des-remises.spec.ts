import { expect } from '@playwright/test';
import { carte } from '../../src/actions';
import { scenario } from '../../src/scenario';
import { afficher, choisirLaPeriodeDeLaPromotion, lireChiffreCle, ouvrirJournal, PROMOTION_DEMO } from './_journal-remises';

/**
 * La synthèse répond à la question du titulaire en fin de mois : combien les remises ont coûté,
 * et à qui on les doit. Le contrôle qui compte est l'addition : les remises accordées sont la part
 * des promotions plus celle des grilles — une ligne cumulée n'y est pas comptée deux fois.
 *
 * Parcours en LECTURE.
 */
scenario('VTE-78', async ({ etape, page }) => {
  await etape(1, async () => {
    await ouvrirJournal(page, /Synthèse/);
    await expect(page.locator('app-kpi-item').filter({ hasText: 'Remises accordées' })).toBeVisible();
  });

  await etape(2, async () => {
    await choisirLaPeriodeDeLaPromotion(page, 'journal-synthese');
    await afficher(page);
    await expect(carte(page, 'Par promotion')).toContainText(PROMOTION_DEMO);
  });

  await etape(3, async () => {
    const total = await lireChiffreCle(page, 'Remises accordées');
    const promotions = await lireChiffreCle(page, 'Par les promotions');
    const grilles = await lireChiffreCle(page, 'Par les remises produit');
    expect(promotions).toBeGreaterThan(0);
    expect(grilles).toBeGreaterThan(0);
    expect(total).toBe(promotions + grilles);
    // Les UG sont à part : elles ne sont pas une remise.
    await expect(carte(page, 'UG vendues')).toContainText('Unités gratuites vendues');
  });
});
