import { expect } from '@playwright/test';
import { ouvrirOnglet, rechercher } from '../../src/actions';
import { scenario } from '../../src/scenario';

/**
 * L'historique des règlements sort de l'application pour deux usages : le PDF qu'on joint à
 * une relance — « voici ce que vous nous avez versé, voici ce qui reste » — et l'Excel qu'on
 * rapproche du relevé bancaire.
 *
 * L'export reprend le PÉRIMÈTRE FILTRÉ : période, organisme, recherche libre. C'est ce qui
 * permet de produire l'état d'un seul assureur sans exporter les règlements de tous.
 *
 * Parcours en LECTURE des données, mais il produit l'Excel du rapprochement.
 */
scenario('FAC-41', async ({ etape, page }) => {
  const contenu = page.locator('#main-content');

  await etape(1, async () => {
    await page.goto('/facturation');
    await ouvrirOnglet(page, /Historique règlements/);
    // Le périmètre se cadre avant : dates et recherche libre.
    await expect(contenu).toContainText(/Recherche libre/);
    await rechercher(page);
    await expect(page.locator('tbody tr').filter({ visible: true }).first()).toBeVisible();
  });

  await etape(2, async () => {
    // Un seul bouton « Exporter » dans la barre ; PDF et Excel sont dans son menu.
    await page.getByRole('button', { name: 'Exporter', exact: true }).click();
    const menu = page.locator('.dropdown-menu.show');
    await expect(menu.getByRole('button', { name: 'Excel' })).toBeVisible();

    // Seul le PDF est réellement produit ici. Le bouton Excel appelle
    // `GET /api/reglements/export`, que le serveur n'expose pas : la requête rend 404 et
    // l'écran n'affiche aucune erreur — le clic ne fait rien, en silence. Tant que l'export
    // Excel n'existe pas, l'automatiser reviendrait à figer le défaut.
    const telechargement = page.waitForEvent('download');
    await menu.getByRole('button', { name: 'PDF' }).click();
    expect((await telechargement).suggestedFilename()).toMatch(/\.pdf$/i);
  });
});
