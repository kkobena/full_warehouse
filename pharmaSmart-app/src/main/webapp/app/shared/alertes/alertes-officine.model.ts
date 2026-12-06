import { Params } from '@angular/router';
import { NavAbilityAction } from 'app/shared/model/nav-item.model';
import { AlertBadgeService } from 'app/shared/services/alert-badge.service';
import { formatCurrencyWithUnit, formatNumber } from 'app/shared/utils/format-utils';

/**
 * Gravité d'une alerte :
 * - CRITIQUE  : le pharmacien doit agir ;
 * - A_TRAITER : à traiter dans la journée ;
 * - ACTIVITE  : traçabilité des dernières 24 h — rien à corriger, à contrôler. Jamais comptée.
 */
export type GraviteAlerte = 'CRITIQUE' | 'A_TRAITER' | 'ACTIVITE';

export interface DroitRequis {
  action: NavAbilityAction;
  sujet: string;
}

export interface LienAlerte {
  route: string[];
  queryParams?: Params;
}

export interface DefinitionAlerte {
  code: string;
  libelle: string;
  /** Ce que compte le chiffre, dit en une ligne. */
  detail: string;
  icone: string;
  gravite: GraviteAlerte;
  compter: (badges: AlertBadgeService) => number;
  /** Ce qui donne son poids au chiffre (argent en jeu, produits importants) ; null s'il n'y a rien à en dire. */
  contexte?: (badges: AlertBadgeService) => string | null;
  /** Écran où l'on traite l'alerte ; absent quand aucun écran ne la liste. */
  lien?: LienAlerte;
  /**
   * Droits pour voir l'alerte. Pour une alerte avec écran, ce sont ceux de l'écran : on ne
   * signale pas à quelqu'un ce qu'il ne peut pas traiter.
   */
  droits: DroitRequis[];
}

/** Alerte prête à afficher : comptée, et dont le lien a été vérifié. */
export interface AlerteOfficine {
  code: string;
  libelle: string;
  detail: string;
  icone: string;
  gravite: GraviteAlerte;
  nombre: number;
  contexte: string | null;
  lien: LienAlerte | null;
}

export interface GroupeAlertes {
  gravite: GraviteAlerte;
  titre: string;
  icone: string;
  alertes: AlerteOfficine[];
}

export const GROUPES_ALERTES: readonly Omit<GroupeAlertes, 'alertes'>[] = [
  { gravite: 'CRITIQUE', titre: 'Critique', icone: 'fa-solid fa-circle-xmark' },
  { gravite: 'A_TRAITER', titre: 'À traiter', icone: 'fa-solid fa-triangle-exclamation' },
  { gravite: 'ACTIVITE', titre: 'Activité des dernières 24 h', icone: 'fa-solid fa-circle-info' },
];

const acces = (sujet: string): DroitRequis => ({ action: 'access', sujet });

/**
 * « 1 250 000 F immobilisés au prix d'achat HT · dont 3 produits de classe A ». La classe A n'est citée que si elle est
 * touchée : « dont 0 » n'apprend rien.
 */
export function contextePeremption(valeur: number, classeA: number): string | null {
  const morceaux: string[] = [];
  if (valeur > 0) {
    morceaux.push(`${formatCurrencyWithUnit(valeur)} immobilisés au prix d'achat HT`);
  }
  if (classeA > 0) {
    morceaux.push(`dont ${formatNumber(classeA)} produit${classeA > 1 ? 's' : ''} de classe A`);
  }
  return morceaux.length > 0 ? morceaux.join(' · ') : null;
}
const affichage = (sujet: string): DroitRequis => ({ action: 'display', sujet });

/**
 * Les alertes de l'officine, dans l'ordre d'affichage. Source unique pour la cloche, le panneau
 * et le bandeau de l'accueil : une alerte ajoutée ici apparaît partout.
 */
export const DEFINITIONS_ALERTES: readonly DefinitionAlerte[] = [
  // ── Critique ──────────────────────────────────────────────────────────────
  {
    code: 'ruptures',
    libelle: 'Ruptures de stock',
    detail: 'Produits dont le stock est épuisé',
    icone: 'fa-solid fa-triangle-exclamation',
    gravite: 'CRITIQUE',
    compter: b => b.ruptureCount(),
    // Le même service compte l'alerte et alimente ce rapport : la liste correspond au chiffre.
    lien: { route: ['/reports/stock'], queryParams: { alerte: 'RUPTURE' } },
    droits: [acces('rapport-stock'), affichage('rapport-stock.stock-alerts')],
  },
  {
    code: 'perimes',
    libelle: 'Périmés en stock',
    detail: 'Produits dont un lot est périmé : à retirer du rayon',
    icone: 'fa-solid fa-ban',
    gravite: 'CRITIQUE',
    compter: b => b.perimeCount(),
    contexte: b => contextePeremption(b.valeurPerimes(), b.perimesClasseA()),
    lien: { route: ['/gestion-peremption'] },
    droits: [acces('peremptions')],
  },
  // ── À traiter ─────────────────────────────────────────────────────────────
  {
    code: 'peremptions-proches',
    libelle: 'Péremptions proches',
    detail: 'Produits qui périment dans moins de 3 mois : à écouler en priorité',
    icone: 'fa-solid fa-clock',
    gravite: 'A_TRAITER',
    // Le serveur compte les périmés parmi les alertes de péremption : on les retire.
    compter: b => Math.max(0, b.peremptionCount() - b.perimeCount()),
    contexte: b => contextePeremption(b.valeurPeremptionsProches(), b.peremptionsProchesClasseA()),
    lien: { route: ['/gestion-peremption'] },
    droits: [acces('peremptions')],
  },
  {
    code: 'a-commander',
    libelle: 'À commander',
    detail: 'Stock insuffisant au regard des ventes',
    icone: 'fa-solid fa-bag-shopping',
    gravite: 'A_TRAITER',
    compter: b => b.urgentCount(),
    lien: { route: ['/commande'], queryParams: { tab: 'SUGGESTIONS' } },
    droits: [acces('commande')],
  },
  {
    code: 'factures-tp-echues',
    libelle: 'Factures tiers payant échues',
    detail: 'Échéance de règlement dépassée',
    icone: 'fa-solid fa-receipt',
    gravite: 'A_TRAITER',
    compter: b => b.facturationOverdueCount(),
    lien: { route: ['/facturation'], queryParams: { onglet: 'factures' } },
    droits: [acces('factures'), affichage('facturation.factures')],
  },
  {
    code: 'factures-fournisseurs-echues',
    libelle: 'Factures fournisseurs échues',
    detail: "Non réglées à l'échéance",
    icone: 'fa-solid fa-truck',
    gravite: 'A_TRAITER',
    compter: b => b.comptesFournisseursOverdueCount(),
    lien: { route: ['/facturation'], queryParams: { onglet: 'comptes-fournisseurs' } },
    droits: [acces('factures'), affichage('facturation.comptes-fournisseurs')],
  },
  // ── Activité ──────────────────────────────────────────────────────────────
  {
    code: 'ajustements',
    libelle: 'Ajustements de stock',
    detail: 'Produits ajustés',
    icone: 'fa-solid fa-sliders',
    gravite: 'ACTIVITE',
    compter: b => b.ajustementCount(),
    lien: { route: ['/features-ajustement'] },
    droits: [acces('ajustements')],
  },
  {
    code: 'prix-modifies',
    libelle: 'Prix modifiés en caisse',
    // Tracés dans le journal technique, qu'aucun écran ne liste : l'alerte informe sans lien.
    detail: 'Prix de vente changés au moment de la vente',
    icone: 'fa-solid fa-dollar-sign',
    gravite: 'ACTIVITE',
    compter: b => b.prixModifCount(),
    // Sans écran à elle, l'alerte suit l'audience des rapports de ventes.
    droits: [acces('rapport-ventes')],
  },
  {
    code: 'entrees-stock',
    libelle: 'Entrées en stock',
    detail: 'Produits entrés en stock',
    icone: 'fa-solid fa-download',
    gravite: 'ACTIVITE',
    compter: b => b.entreeCount(),
    droits: [acces('commande')],
  },
];
