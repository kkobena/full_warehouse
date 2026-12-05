import { expect, test } from '@playwright/test';
import { assurerPanierVide, chercherProduit, ouvrirCelluleEditable, saisirQuantite } from '../src/actions';

/**
 * La boucle clavier du comptant : produit → quantité → Entrée → produit suivant, puis Entrée dans
 * la recherche vide → règlement.
 *
 * Le focus y était donné par des délais (100, 150, 200 ms) qui décidaient en silence QUI gagnait
 * quand deux demandes se croisaient. Le cas qui a motivé ce test : au premier article, le pavé de
 * règlement apparaît et posait le focus sur l'espèces ; la recherche produit ne le reprenait que
 * parce que son délai était plus long. Depuis le lot 10, l'ordre est explicite
 * (`PlanificateurFocus`) — ce test vérifie qu'il donne le même parcours au caissier.
 *
 * Parcours ÉCRIVANT dans la base : la vente en cours est annulée à la fin.
 */
test('comptant : le focus suit la boucle clavier du comptoir', async ({ page }) => {
  test.setTimeout(90_000);
  const produit = 'PARACETAMOL TEVA 500 mg';
  const recherche = page.locator('#produitbox');
  const quantite = page.locator('#quantiteSaisie');
  const lignes = page.locator('tbody tr').filter({ visible: true });

  await assurerPanierVide(page);
  await page.goto('/sales-home');
  await expect(recherche).toBeFocused();

  await chercherProduit(page, produit);
  await expect(quantite).toBeFocused();
  await saisirQuantite(page, '2');
  await quantite.press('Enter');
  await expect(lignes.first()).toContainText(produit);

  // Le pavé de règlement vient d'apparaître : il ne doit pas garder le focus.
  await expect(page.locator('#CASH')).toBeVisible();
  await expect(recherche).toBeFocused();

  // Entrée dans la recherche vide : direction le règlement, champ espèces.
  await recherche.press('Enter');
  await expect(page.locator('#CASH')).toBeFocused();

  // ── Remise en état : la vente en cours est abandonnée. ─────────────────────────────────
  await page.getByRole('button', { name: 'Annuler' }).click();
  const confirmation = page.locator('.modal-content');
  await expect(confirmation).toBeVisible();
  await confirmation.getByRole('button', { name: 'Oui' }).click();
  await expect(lignes.filter({ hasText: produit })).toHaveCount(0);
});

/**
 * Focus à l'ouverture de chaque onglet : comptant → recherche produit ; assurance, carnet et devis
 * → recherche client (aucun client choisi). Trois délais concurrents (100, 200, 250 ms) le
 * décidaient ; depuis le lot 10, c'est l'onglet (`focusInitial`).
 */
/**
 * Changement de type de vente depuis le menu : AVEC les animations, comme dans tout navigateur.
 *
 * La campagne coupe les animations (`reducedMotion: 'reduce'`, pour des captures nettes) — et ngbNav avec
 * elles. Or c'est le fondu de ngbNav qui retarde la création de l'onglet : avec lui, le focus demandé au
 * changement d'onglet passait avant que l'onglet existe, et restait sur le lien du menu. La régression
 * (2026-12-05) était invisible ici tant que ce test tournait sans animation.
 */
test.describe('avec les animations', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } });

  for (const ecran of ['/sales-home', '/sales-home/prevente']) {
    test(`ouverture des onglets (${ecran}) : le focus va là où le caissier commence`, async ({ page }) => {
      test.setTimeout(90_000);
      // Pendant le fondu, l'onglet sortant est encore dans la page : on vise le champ de l'onglet actif.
      const rechercheAssure = page.locator('.tab-pane.active').getByPlaceholder(/Rechercher un client assur/i);
      const rechercheProduit = page.locator('.tab-pane.active #produitbox');

      await assurerPanierVide(page);
      await page.goto(ecran);
      await expect(rechercheProduit).toBeFocused();

      await page.getByRole('tab', { name: /Assurance/ }).click();
      await expect(rechercheAssure).toBeFocused();

      await page.getByRole('tab', { name: /Carnet/ }).click();
      await expect(rechercheAssure).toBeFocused();

      await page.getByRole('tab', { name: /Comptant/ }).click();
      await expect(rechercheProduit).toBeFocused();
    });
  }

  test('ouverture de la proforma : le focus va à la recherche client', async ({ page }) => {
    await page.goto('/sales-home/devis');
    await expect(page.getByPlaceholder('Rechercher un client...')).toBeFocused();

    await page.getByRole('tab', { name: /Carnet/ }).click();
    await expect(page.locator('.tab-pane.active').getByPlaceholder(/Rechercher un client assur/i)).toBeFocused();
  });
});

/**
 * Correction du panier au clavier : ↓ change de ligne, + ajoute une unité et le focus RESTE sur la
 * ligne après le rechargement du panier (au lieu de repartir à la recherche produit), Ctrl+↑ dans
 * une cellule ouverte ouvre la même colonne sur la ligne voisine. Ces retours de focus attendaient
 * le rendu par des délais de 30 et 50 ms (lot 10).
 */
test('panier : le focus reste dans la grille pendant les corrections', async ({ page }) => {
  test.setTimeout(120_000);
  const lignes = page.locator('tr[data-line-id]');

  await assurerPanierVide(page);
  await page.goto('/sales-home');
  // Une unité de chaque ; les corrections portent sur le PARACETAMOL, bien approvisionné
  // (l'ATORVASTATINE est tenue à 20 au moins par 23b_etats_parcours_vente.sql, pas davantage).
  // L'ordre des lignes n'est pas présumé.
  const paracetamol = 'PARACETAMOL TEVA 500 mg';
  for (const produit of ['ATORVASTATINE VIATRIS SANTE 80 mg', paracetamol]) {
    await chercherProduit(page, produit);
    await saisirQuantite(page, '1');
    await page.locator('#quantiteSaisie').press('Enter');
    await expect(lignes.filter({ hasText: produit })).toHaveCount(1);
  }
  await expect(lignes).toHaveCount(2);
  const rangParacetamol = (await lignes.nth(0).innerText()).includes(paracetamol) ? 0 : 1;
  const cible = lignes.nth(rangParacetamol);
  const autre = lignes.nth(1 - rangParacetamol);
  const versCible = rangParacetamol === 1 ? 'ArrowDown' : 'ArrowUp';
  const versAutre = rangParacetamol === 1 ? 'ArrowUp' : 'ArrowDown';

  // ↓ ou ↑ depuis l'autre ligne : celle du PARACETAMOL est sélectionnée et focalisée.
  await autre.locator('td').first().click();
  await expect(autre).toBeFocused();
  await page.keyboard.press(versCible);
  await expect(cible).toBeFocused();
  await expect(cible).toHaveAttribute('aria-selected', 'true');

  // + : une unité de plus, le panier se recharge, la ligne garde le focus.
  const avant = await cible.innerText();
  await page.keyboard.press('+');
  await expect(cible).not.toHaveText(avant);
  await expect(cible).toBeFocused();

  // Ctrl+↑/↓ dans une cellule ouverte : la même colonne s'ouvre sur l'autre ligne.
  await ouvrirCelluleEditable(cible, 0);
  await page.keyboard.press(`Control+${versAutre}`);
  await expect(autre.locator('input[type="number"]').first()).toBeFocused();
  await page.keyboard.press('Escape');

  // ── Remise en état : la vente en cours est abandonnée. ─────────────────────────────────
  await page.getByRole('button', { name: 'Annuler' }).click();
  const confirmation = page.locator('.modal-content');
  await expect(confirmation).toBeVisible();
  await confirmation.getByRole('button', { name: 'Oui' }).click();
  await expect(lignes).toHaveCount(0);
});
