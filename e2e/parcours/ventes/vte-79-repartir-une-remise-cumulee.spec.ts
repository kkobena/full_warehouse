import { expect } from '@playwright/test';
import { ouvrirOnglet } from '../../src/actions';
import { scenario } from '../../src/scenario';
import { afficher, choisirLaPeriodeDeLaPromotion, lignesDuJournal, ouvrirJournal } from './_journal-remises';

// Le filtre se nomme « Cumul », la cellule d'origine porte le libellé complet.
const ORIGINE_CUMUL = 'Promotion et remise produit';

/**
 * La raison d'être du journal : une ligne remisée à 15 % — 10 % par la promotion, 5 % par la
 * grille du produit — ne doit pas faire porter à l'opération la remise habituelle du client. La
 * même ligne paraît dans les deux journaux, chacun pour sa seule part.
 *
 * Les filtres sont partagés par les onglets : l'origine « Cumul » choisie sur les promotions
 * vaut encore sur les remises produit.
 *
 * Parcours en LECTURE.
 */
scenario('VTE-79', async ({ etape, page }) => {
  const lignes = lignesDuJournal(page);
  let ticket = '';

  await etape(1, async () => {
    await ouvrirJournal(page, /Promotions/);
    await choisirLaPeriodeDeLaPromotion(page, 'journal-PROMOTIONS');
  });

  await etape(2, async () => {
    await page.getByRole('group', { name: 'Origine de la remise' }).getByRole('button', { name: 'Cumul' }).click();
    await afficher(page);
    await expect(lignes.first()).toContainText(ORIGINE_CUMUL);
    // Aucune ligne d'une autre origine sur la page.
    await expect(lignes.filter({ hasNotText: ORIGINE_CUMUL })).toHaveCount(0);
    ticket = (await lignes.first().locator('td').nth(1).innerText()).trim();
    expect(ticket).not.toBe('');
  });

  await etape(3, async () => {
    await ouvrirOnglet(page, /Remises produit/);
    await expect(lignes.first()).toContainText(ORIGINE_CUMUL);
    await expect(lignes.filter({ hasText: ticket }).first()).toBeVisible();
  });
});
