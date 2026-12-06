import { expect, type Locator, type Page } from '@playwright/test';
import { ouvrirOnglet, saisirDate } from '../../src/actions';
import { lire, rejouerJeuDemo } from '../../src/base-de-donnees';

/**
 * Le journal des remises lit des ventes passées : celles que `scripts/demo-data/19b_promotions.sql`
 * a promues sur les quatre semaines qui précèdent son passage, sous la promotion
 * « Opération soins −10 % », terminée la veille. L'écran s'ouvre sur le mois en cours, qui peut
 * n'en contenir aucune un début de mois : les parcours posent donc la période de la promotion.
 *
 * Parcours en LECTURE de l'écran ; la préparation, elle, peut rejouer 19b (voir
 * {@link assurerPromotionDemo}), qui n'attribue à la promotion que des remises déjà accordées.
 */
export const PROMOTION_DEMO = 'Opération soins −10 %';
const CODE_PROMOTION_DEMO = 'DEMO-SOINS';

/**
 * La promotion de démonstration, avec des lignes promues. Absente (base chargée sans 19b) ou vidée de
 * ses lignes, elle est reposée en rejouant `19b_promotions.sql`, prévu pour être rejoué : il retire la
 * promotion et rend ses lignes à la grille avant de la reposer, sans changer aucun montant.
 *
 * Supposer « les quatre dernières semaines » rendait aussi ces parcours périssables : un mois après le
 * chargement, la période visée ne contenait plus aucune ligne promue. Ils lisent désormais ses dates.
 */
function assurerPromotionDemo(): { du: Date; au: Date } {
  const lignesPromues = (): number =>
    Number(lire(`SELECT count(*) FROM sales_line sl JOIN promotion p ON p.id = sl.promotion_id WHERE p.code = '${CODE_PROMOTION_DEMO}'`));
  if (lignesPromues() === 0) {
    rejouerJeuDemo('19b_promotions.sql');
  }
  const [du, au] = lire(`SELECT date_debut || ' ' || date_fin FROM promotion WHERE code = '${CODE_PROMOTION_DEMO}'`).split(' ');
  if (!du || !au) {
    throw new Error(`promotion ${CODE_PROMOTION_DEMO} absente après 19b_promotions.sql`);
  }
  const jour = (iso: string): Date => {
    const [a, m, j] = iso.split('-').map(Number);
    return new Date(a, m - 1, j);
  };
  return { du: jour(du), au: jour(au) };
}

/** La période de la promotion de démonstration, dans la barre de filtres `prefixe`. */
export async function choisirLaPeriodeDeLaPromotion(page: Page, prefixe: string): Promise<void> {
  const { du, au } = assurerPromotionDemo();
  // Le début d'abord : la fin ne peut précéder le début, et le début ne peut suivre la fin.
  await saisirDate(page, `${prefixe}-du`, du);
  await saisirDate(page, `${prefixe}-au`, au);
}

/** « Rechercher » : relance la lecture. Les filtres s'appliquent déjà d'eux-mêmes ; le clic garantit une page fraîche. */
export async function afficher(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Rechercher', exact: true }).click();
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
