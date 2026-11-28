import { expect, test } from '@playwright/test';
import { carte, choisirDansSelect, ouvrirOnglet } from '../../src/actions';
import { lire } from '../../src/base-de-donnees';
import { scenario } from '../../src/scenario';

/**
 * Un export qu'on attend chaque mois ne doit pas dépendre de la mémoire de quelqu'un : le modèle
 * se règle une fois et part seul. « Exporter maintenant » le rejoue sur-le-champ — c'est ce qui
 * prouve, sans attendre l'échéance, que le modèle produit bien son fichier.
 *
 * Parcours ÉCRIVANT : il crée un modèle « ESSAI E2E », le supprime à la fin et vérifie qu'il n'en
 * reste aucun. Le fichier produit reste dans l'historique (il expire de lui-même) : le modèle
 * supprimé ne fait que s'en détacher.
 */
const EXPORT = 'Lignes remisées et UG';
const MODELE = 'ESSAI E2E Lignes remisées du mois';

test.afterAll(() => {
  expect(lire(`SELECT count(*) FROM export_modele WHERE libelle = '${MODELE}'`)).toBe('0');
});

scenario('RPT-50', async ({ etape, page }) => {
  const ligneModele = page.locator('tbody tr').filter({ hasText: MODELE });

  try {
    await etape(1, async () => {
      await page.goto('/exports');
      const fiche = carte(page, EXPORT);
      await fiche.getByRole('button', { name: "Préparer l'export" }).click();
      await fiche.getByRole('button', { name: 'Enregistrer comme modèle' }).click();
      // Le panneau s'ouvre sur l'onglet Modèles, l'export déjà choisi.
      await expect(page.getByRole('heading', { name: 'Nouveau modèle' })).toBeVisible();
    });

    await etape(2, async () => {
      await page.getByLabel('Nom').fill(MODELE);
      await choisirDansSelect(page, 'modeleFrequence', 'Chaque mois');
      await choisirDansSelect(page, 'modeleJour', 'Le 1');
      await choisirDansSelect(page, 'modeleHeure', '6 h');
      await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
      await expect(ligneModele).toBeVisible();
      await expect(ligneModele).toContainText('Le 1 de chaque mois à 06:00');
      // La prochaine exécution est datée : le modèle est bien programmé.
      await expect(ligneModele).toContainText(/\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}/);
    });

    await etape(3, async () => {
      await page.getByRole('button', { name: `Exporter maintenant : ${MODELE}` }).click();
      // L'exécution bascule d'elle-même sur l'historique.
      const fichier = page
        .locator('tbody tr')
        .filter({ hasText: `Modèle : ${MODELE}` })
        .first();
      await expect(fichier).toBeVisible({ timeout: 20000 });
      await expect(fichier).toContainText(EXPORT);
    });
  } finally {
    await ouvrirOnglet(page, /Modèles/);
    const supprimer = page.getByRole('button', { name: `Supprimer ${MODELE}` });
    for (let restants = await supprimer.count(); restants > 0; restants--) {
      await supprimer.first().click();
      await expect(supprimer).toHaveCount(restants - 1);
    }
  }
});
