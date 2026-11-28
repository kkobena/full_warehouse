import { expect } from '@playwright/test';
import { scenario } from '../../src/scenario';
import { afficher, choisirLaPeriodeDeLaPromotion, lignesDuJournal, lireChiffreCle, ouvrirJournal } from './_journal-remises';

/**
 * Une UG n'a rien coûté : tout son prix, hors taxe et remise déduite, est marge. Les états de
 * marge la comptent pourtant au prix d'achat (docs/PLAN-COUT-ACHAT-UG.md) — ce journal est le
 * seul endroit où l'officine voit ce qu'elles ont réellement rapporté.
 *
 * Les UG du jeu de démonstration viennent de `19_declaration_ca.sql`.
 *
 * Parcours en LECTURE.
 */
scenario('VTE-80', async ({ etape, page }) => {
  const lignes = lignesDuJournal(page);

  await etape(1, async () => {
    await ouvrirJournal(page, /UG vendues/);
    await expect(page.getByRole('columnheader', { name: 'Dont UG' })).toBeVisible();
  });

  await etape(2, async () => {
    await choisirLaPeriodeDeLaPromotion(page, 'journal-UG');
    await afficher(page);
    await expect(lignes.first()).toBeVisible();
    await expect(page.getByText('Aucune ligne sur cette période')).toHaveCount(0);
  });

  await etape(3, async () => {
    expect(await lireChiffreCle(page, 'UG vendues')).toBeGreaterThan(0);
    expect(await lireChiffreCle(page, 'Valeur au tarif')).toBeGreaterThan(0);
    expect(await lireChiffreCle(page, 'Marge des UG')).toBeGreaterThan(0);
    expect(await lireChiffreCle(page, "Coût d'achat évité")).toBeGreaterThan(0);
  });
});
