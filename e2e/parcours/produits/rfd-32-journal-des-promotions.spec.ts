import { expect } from '@playwright/test';
import { ouvrirOnglet } from '../../src/actions';
import { scenario } from '../../src/scenario';
import { afficher, choisirLaPeriodeDeLaPromotion, lignesDuJournal, PROMOTION_DEMO } from '../ventes/_journal-remises';

/**
 * Le module Promotions ne s'arrête plus à la liste des opérations : son second onglet montre ce
 * qu'elles ont remisé, ticket par ticket. C'est le journal de Gestion Courante, le même composant
 * — l'écran ne peut donc pas dire autre chose que le journal.
 *
 * Parcours en LECTURE, sur la promotion passée du jeu de démonstration (19b_promotions.sql) : il ne
 * crée ni ne supprime aucune promotion.
 */
scenario('RFD-32', async ({ etape, page }) => {
  const lignes = lignesDuJournal(page);

  await etape(1, async () => {
    await page.goto('/promotions');
    await expect(page.getByRole('tab', { name: /Journal/ })).toBeVisible();
  });

  await etape(2, async () => {
    await ouvrirOnglet(page, /Journal/);
    await expect(page.getByRole('columnheader', { name: 'Promotion' })).toBeVisible();
  });

  await etape(3, async () => {
    await choisirLaPeriodeDeLaPromotion(page, 'journal-PROMOTIONS');
    await afficher(page);
    await expect(lignes.filter({ hasText: PROMOTION_DEMO }).first()).toBeVisible();
  });
});
