import { expect } from '@playwright/test';
import { ajouterAuPanier, assurerCaisseOuverte, assurerPanierVide } from '../../src/actions';
import { scenario } from '../../src/scenario';

/**
 * Un client revient pour « la même chose que la dernière fois ». Dans la fiche, « Re-délivrer »
 * présélectionne le produit dans la recherche — avec son prix et son stock du jour — et la vente
 * suit son circuit ordinaire : les contrôles de stock et de prix s'appliquent comme d'habitude.
 *
 * Le produit re-délivré est le PREMIER de la liste, le plus récemment délivré — pas un libellé
 * figé : la liste suit l'historique du client, et VTE-52, joué juste avant, vend à ce même client.
 * Un nom écrit en dur (« SAVON DE MARSEILLE 100ML ») échouait donc selon l'ordre des parcours.
 *
 * Parcours en LECTURE : la vente commencée est abandonnée.
 */
scenario('VTE-70', async ({ etape, page }) => {
  const matricule = 'CNAM01-000098';
  // Le bon doit être unique par client : l'application refuse un bon déjà employé.
  const numeroBon = 'BON' + Date.now().toString().slice(-9);
  const modale = page.locator('.modal-content');
  const panneau = page.locator('app-fiche-client-panel');
  const contenu = page.locator('#main-content');

  await assurerCaisseOuverte(page);
  await assurerPanierVide(page);
  await page.getByRole('tab', { name: /Assurance/ }).click();
  const recherche = page.getByPlaceholder('Rechercher un client assuré');
  await recherche.fill('TRAORE');
  await recherche.press('Enter');
  await modale.locator('tbody tr').filter({ hasText: matricule }).first().dblclick();
  await expect(contenu).toContainText(matricule);
  const bon = page.getByPlaceholder('Numéro de bon');
  await bon.click();
  await bon.pressSequentially(numeroBon, { delay: 25 });
  await bon.press('Enter');

  await etape(1, async () => {
    await page.getByRole('button', { name: 'Voir la fiche client' }).click();
    await expect(panneau).toContainText('Dernières délivrances');
  });
  const premiere = panneau
    .locator('tbody tr')
    .filter({ has: page.locator('.pharma-product-name') })
    .first();
  const produit = (await premiere.locator('.pharma-product-name').innerText()).trim();
  expect(produit).not.toBe('');

  await etape(2, async () => {
    await premiere.getByRole('button', { name: 'Re-délivrer ce produit' }).click();
    await expect(panneau).toBeHidden();
    // Le produit est présélectionné, avec son prix du jour.
    await expect(contenu).toContainText(produit);
    await expect(contenu).toContainText(/Prix\s*:\s*[\d\s]*\d/);
  });

  await etape(3, async () => {
    await ajouterAuPanier(page, '1');
    await expect(page.locator('tbody tr').filter({ visible: true }).first()).toContainText(produit);
  });

  await assurerPanierVide(page);
});
