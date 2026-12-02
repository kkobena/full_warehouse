import { DroitDetail } from 'app/shared/lien-detail/cibles-detail';

/**
 * Lien d'une ligne de tableau, renvoyé par le serveur dans le champ réservé `_lien` (`WidgetFormat.lien`) : la ligne
 * ouvre l'écran où l'on agit sur ce qu'elle désigne.
 */
export interface LienLigne {
  cible: string;
  id: number | string;
  /** Date de début (YYYY-MM-DD), pour une cible qui filtre par période. */
  du?: string;
  /** Date de fin (YYYY-MM-DD), avec `du`. */
  au?: string;
}

export interface DestinationLigne {
  commandes: unknown[];
  queryParams?: Record<string, string>;
  droits: DroitDetail[];
  libelle: string;
}

/** Champ réservé d'une ligne ; jamais affiché comme une colonne. */
export const CHAMP_LIEN = '_lien';

/** L'écran à ouvrir pour une ligne ; null si la cible est inconnue de cette version du front. */
export function destinationDeLigne(lien: LienLigne | null | undefined): DestinationLigne | null {
  if (lien?.id == null) {
    return null;
  }
  switch (lien.cible) {
    case 'produit':
      return {
        commandes: ['/produits', lien.id, 'edit'],
        droits: [{ action: 'access', sujet: 'catalogue' }],
        libelle: 'Ouvrir la fiche produit',
      };
    case 'differe-client':
      return {
        commandes: ['/differes'],
        queryParams: { client: String(lien.id), ...(lien.du ? { du: lien.du } : {}) },
        droits: [],
        libelle: 'Voir les différés du client',
      };
    case 'factures':
      return {
        commandes: ['/facturation'],
        queryParams: { onglet: 'factures' },
        droits: [{ action: 'access', sujet: 'factures' }],
        libelle: 'Voir les factures tiers payant',
      };
    case 'mvt-caisse':
      // `id` : le caissier ; `du` / `au` : de l'ouverture de sa caisse à sa fermeture (ou à aujourd'hui)
      return {
        commandes: ['/mvt-caisse'],
        queryParams: {
          onglet: 'mvt-caisse',
          operateur: String(lien.id),
          ...(lien.du ? { du: lien.du } : {}),
          ...(lien.au ? { au: lien.au } : {}),
        },
        droits: [
          { action: 'access', sujet: 'mvt-caisse' },
          { action: 'display', sujet: 'mvt-caisse.mvt-caisse' },
        ],
        libelle: 'Voir les mouvements de cette caisse',
      };
    default:
      return null;
  }
}
