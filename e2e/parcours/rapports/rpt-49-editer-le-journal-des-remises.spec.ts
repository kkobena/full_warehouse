import { expect } from '@playwright/test';
import { carte, choisirDansSelect } from '../../src/actions';
import { scenario } from '../../src/scenario';

/**
 * Le menu Exports rassemble les éditions de fin de mois : le journal des remises y est réglé et
 * téléchargé sans ouvrir son écran. Le fichier est celui de l'écran — même service, mêmes
 * totaux —, seule la porte d'entrée change.
 *
 * Parcours en LECTURE : il produit un fichier, il ne modifie rien. La période reste celle que
 * propose le catalogue (le mois en cours) : le fichier se produit même si elle est vide.
 */
const EDITION = 'Journal des remises, promotions et UG';

scenario('RPT-49', async ({ etape, page }) => {
  const fiche = carte(page, EDITION);

  await etape(1, async () => {
    await page.goto('/exports');
    await expect(fiche).toBeVisible();
  });

  await etape(2, async () => {
    await fiche.getByRole('button', { name: "Préparer l'export" }).click();
    await expect(fiche.getByRole('group', { name: "Réglage de l'export" })).toBeVisible();
  });

  await etape(3, async () => {
    // Une seule partie : le journal des promotions.
    await fiche.locator('summary', { hasText: 'Réglages' }).click();
    await choisirDansSelect(page, 'JOURNAL_REMISES-JOURNAL', 'Promotions');
    await fiche.getByRole('group', { name: 'Format du fichier' }).getByRole('button', { name: /Excel/ }).click();

    const telechargement = page.waitForEvent('download');
    await fiche.getByRole('button', { name: 'Exporter', exact: true }).click();
    const fichier = await telechargement;
    expect(fichier.suggestedFilename()).toMatch(/\.xlsx$/);
  });
});
