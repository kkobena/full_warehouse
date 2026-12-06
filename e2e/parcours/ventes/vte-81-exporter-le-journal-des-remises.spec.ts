import { type Download, expect } from '@playwright/test';
import { scenario } from '../../src/scenario';
import { afficher, choisirLaPeriodeDeLaPromotion, ouvrirJournal } from './_journal-remises';

/**
 * Depuis la synthèse, l'export porte tout : la synthèse et les trois journaux. Le classeur se
 * retravaille (une feuille par partie), le PDF se transmet. On attend le FICHIER : c'est la seule
 * preuve que l'export a abouti.
 *
 * Parcours en LECTURE : il produit un fichier, il ne modifie rien.
 */
scenario('VTE-81', async ({ etape, page }) => {
  let telechargement: Promise<Download> | undefined;

  await etape(1, async () => {
    await ouvrirJournal(page, /Synthèse/);
    await choisirLaPeriodeDeLaPromotion(page, 'journal-synthese');
    await afficher(page);
    await expect(page.locator('app-kpi-item').first()).toContainText(/\d/);
  });

  await etape(2, async () => {
    await page.getByRole('button', { name: 'Exporter', exact: true }).click();
    const excel = page.getByRole('menuitem', { name: 'Excel' }).or(page.locator('[ngbdropdownitem]', { hasText: 'Excel' }));
    await expect(excel.first()).toBeVisible();
    telechargement = page.waitForEvent('download');
    await excel.first().click();
  });

  await etape(3, async () => {
    const fichier = await telechargement!;
    // Nommé d'après la période : journal-remises-AAAAMMJJ-AAAAMMJJ.xlsx
    expect(fichier.suggestedFilename()).toMatch(/^journal-remises-\d{8}-\d{8}\.xlsx$/);
  });
});
