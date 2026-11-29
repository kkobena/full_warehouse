import { expect, type Locator, type Page } from '@playwright/test';
import { ouvrirOnglet, saisirDate } from '../../src/actions';

/**
 * Le journal des remises lit des ventes passées : celles que `scripts/demo-data/19b_promotions.sql`
 * a promues sur les quatre semaines qui précèdent le chargement, sous la promotion
 * « Opération soins −10 % », terminée la veille. L'écran s'ouvre sur le mois en cours, qui peut
 * n'en contenir aucune un début de mois : les parcours posent donc la période de la promotion.
 *
 * Parcours en LECTURE : ils ne vendent rien et ne modifient aucune remise.
 */
export const PROMOTION_DEMO = 'Opération soins −10 %';

/** Le jour, `decalage` jours avant aujourd'hui. */
function ilYA(decalage: number): Date {
  const jour = new Date();
  jour.setDate(jour.getDate() - decalage);
  return jour;
}

/** Les quatre semaines de la promotion de démonstration, dans la barre de filtres `prefixe`. */
export async function choisirLaPeriodeDeLaPromotion(page: Page, prefixe: string): Promise<void> {
  // Le début d'abord : la fin ne peut précéder le début, et le début ne peut suivre la fin.
  await saisirDate(page, `${prefixe}-du`, ilYA(28));
  await saisirDate(page, `${prefixe}-au`, ilYA(1));
}

/** « Afficher » : relance la lecture. Les filtres s'appliquent déjà d'eux-mêmes ; le clic garantit une page fraîche. */
export async function afficher(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Afficher', exact: true }).click();
}

/** Ouvre le journal sur l'onglet voulu, par le menu vertical comme l'utilisateur. */
export async function ouvrirJournal(page: Page, onglet: RegExp | string): Promise<void> {
  await page.goto('/journal-remises');
  await ouvrirOnglet(page, onglet);
}

/** Un chiffre clé du bandeau, par son libellé. */
export function chiffreCle(page: Page, libelle: string): Locator {
  return page.locator('app-kpi-item').filter({ hasText: libelle }).first();
}

/** La valeur entière d'un chiffre clé : « 12 480 F » donne 12480. */
export async function lireChiffreCle(page: Page, libelle: string): Promise<number> {
  const cle = chiffreCle(page, libelle);
  await expect(cle).toContainText(/\d/);
  const valeur = await cle.locator('.kpi-strip-value').first().innerText();
  return Number(valeur.replace(/\D/g, ''));
}

/** Les lignes du tableau paginé de l'onglet ouvert. */
export function lignesDuJournal(page: Page): Locator {
  return page.locator('app-journal-remises-lignes tbody tr').filter({ visible: true });
}
