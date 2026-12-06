import { expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { scenario } from '../../src/scenario';

/**
 * L'export de l'accueil suit celui du pilotage : on choisit les tuiles et le format, on reçoit un
 * seul fichier. Ce que le parcours garde, c'est le contrat avec l'utilisateur : tout est coché la
 * première fois, la tuile qu'il a écartée le reste à l'export suivant — sur cet accueil.
 *
 * Les fichiers sont vérifiés par leur en-tête et leur nom : le contenu (ordre de la grille, chiffres
 * de l'écran, vraies cellules) est couvert par RapportAccueilServiceImplTest et
 * RapportAccueilClasseurTest.
 */
scenario('HOME-26', async ({ etape, page }) => {
  const fenetre = page.locator('ngb-modal-window');
  const cases = fenetre.locator('.tuiles-liste app-checkbox');
  let tuileEcartee = '';

  await etape(1, async () => {
    await page.goto('/');
    // Une sélection retenue d'une campagne précédente fausserait « tout est coché »
    await page.evaluate(() =>
      Object.keys(localStorage)
        .filter(cle => cle.startsWith('accueil-export-selection:'))
        .forEach(cle => localStorage.removeItem(cle)),
    );
    await page.getByRole('button', { name: 'Exporter', exact: true }).click({ timeout: 30000 });
    await expect(cases.first()).toBeVisible();
    await expect(fenetre.locator('.tuiles-liste input[type="checkbox"]:not(:checked)')).toHaveCount(0);
  });

  await etape(2, async () => {
    tuileEcartee = (await cases.first().innerText()).trim();
    await cases.first().locator('input').uncheck();
    await fenetre.getByLabel('PDF', { exact: true }).check();

    const reponse = page.waitForResponse(r => /\/api\/dashboard-layouts\/\d+\/rapport\/pdf$/.test(r.url()), { timeout: 60000 });
    const telechargement = page.waitForEvent('download', { timeout: 60000 });
    await fenetre.getByRole('button', { name: 'Exporter', exact: true }).click();

    // Le nom porte la période ; en navigateur, le PDF s'ouvre dans un onglet sous un nom de blob,
    // c'est donc la réponse du serveur qui le dit (l'application de bureau, elle, le reprend)
    expect((await reponse).headers()['content-disposition']).toMatch(/filename="accueil-\d{4}-\d{2}-\d{2}-\d{4}-\d{2}-\d{2}\.pdf"/);
    const fichier = await telechargement;
    expect(fichier.suggestedFilename()).toMatch(/\.pdf$/);
    const contenu = readFileSync(await fichier.path());
    expect(contenu.subarray(0, 4).toString()).toBe('%PDF');
    expect(contenu.length).toBeGreaterThan(5000);
    await expect(fenetre).toBeHidden();
  });

  await etape(3, async () => {
    await page.getByRole('button', { name: 'Exporter', exact: true }).click();
    await expect(cases.first()).toBeVisible();
    await expect(cases.filter({ hasText: tuileEcartee }).first().locator('input')).not.toBeChecked();
    await expect(cases.nth(1).locator('input')).toBeChecked();
  });

  await etape(4, async () => {
    await fenetre.getByLabel('Excel', { exact: true }).check();
    const reponse = page.waitForResponse(r => /\/api\/dashboard-layouts\/\d+\/rapport\/xlsx$/.test(r.url()), { timeout: 60000 });
    const telechargement = page.waitForEvent('download', { timeout: 60000 });
    await fenetre.getByRole('button', { name: 'Exporter', exact: true }).click();

    expect((await reponse).headers()['content-disposition']).toMatch(/filename="accueil-\d{4}-\d{2}-\d{2}-\d{4}-\d{2}-\d{2}\.xlsx"/);
    const fichier = await telechargement;
    expect(fichier.suggestedFilename()).toMatch(/^accueil-.*\.xlsx$/);
    // Un classeur est une archive zip ; sa première feuille est la synthèse
    const contenu = readFileSync(await fichier.path());
    expect(contenu.subarray(0, 2).toString()).toBe('PK');
    expect(contenu.toString('latin1')).toContain('xl/worksheets/sheet1.xml');
    await expect(fenetre).toBeHidden();
  });
});
