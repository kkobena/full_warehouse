import { NavAbilityAction } from 'app/shared/model/nav-item.model';

/**
 * Écrans qui expliquent un chiffre de l'accueil ou d'une tuile du tableau de bord. Une seule table, pour que la carte
 * de l'accueil et la tuile du même chiffre mènent au même endroit.
 */
export type CibleDetail =
  | 'pilotage-tableau-de-bord'
  | 'pilotage-analyser-produits'
  | 'pilotage-rentabilite'
  | 'pilotage-achats-stock'
  | 'pilotage-tresorerie'
  | 'pilotage-clients-equipe'
  | 'rapport-ventes'
  | 'rapport-stock-alertes'
  | 'rapport-stock-valorisation'
  | 'rapport-stock-abc'
  | 'rapport-fournisseurs'
  | 'facturation-edition'
  | 'facturation-factures'
  | 'differes'
  | 'gestion-caisses'
  | 'gestion-peremption';

/** Bornes de la période affichée, au format `YYYY-MM-DD`. */
export interface PeriodeDetail {
  du: string;
  au: string;
}

export interface DroitDetail {
  action: NavAbilityAction;
  sujet: string;
}

export interface LienDetail {
  route: string;
  queryParams: Record<string, string>;
}

/**
 * Comment la cible lit une période :
 * - `pilotage` : `periode=PERSONNALISEE&du=…&au=…` (`pilotage-page.component.ts`) ;
 * - `rapport` : `du=…&au=…`, lus par le rapport ouvert par défaut ;
 * - `aucune` : un encours ou une photographie du jour, que la période ne déplace pas.
 */
type LecturePeriode = 'pilotage' | 'rapport' | 'aucune';

interface DefinitionCible {
  route: string;
  queryParams?: Record<string, string>;
  /** Tous exigés. Vide : la route ne contrôle que l'authentification. */
  droits: DroitDetail[];
  libelle: string;
  periode: LecturePeriode;
}

const pilotage = (onglet: string, libelle: string, extra: Record<string, string> = {}): DefinitionCible => ({
  route: '/pilotage',
  queryParams: { onglet, ...extra },
  droits: [
    { action: 'access', sujet: 'pilotage' },
    { action: 'display', sujet: `pilotage.${onglet}` },
  ],
  libelle,
  periode: 'pilotage',
});

const rapportStock = (onglet: string, libelle: string): DefinitionCible => ({
  route: '/reports/stock',
  queryParams: { onglet },
  droits: [
    { action: 'access', sujet: 'rapport-stock' },
    { action: 'display', sujet: `rapport-stock.${onglet}` },
  ],
  libelle,
  periode: 'aucune',
});

const facturation = (onglet: string, libelle: string): DefinitionCible => ({
  route: '/facturation',
  queryParams: { onglet },
  droits: [{ action: 'access', sujet: 'factures' }],
  libelle,
  periode: 'aucune',
});

export const CIBLES_DETAIL: Readonly<Record<CibleDetail, DefinitionCible>> = {
  'pilotage-tableau-de-bord': pilotage('tableau-de-bord', "Évolution du chiffre d'affaires sur la période"),
  'pilotage-analyser-produits': pilotage('analyser', 'Analyser tous les produits (Pareto)', { axe: 'PRODUIT' }),
  'pilotage-rentabilite': pilotage('rentabilite-remises', 'Rentabilité et remises de la période'),
  'pilotage-achats-stock': pilotage('achats-stock', 'Achats et stock de la période'),
  'pilotage-tresorerie': pilotage('tresorerie-tiers-payant', 'Trésorerie et tiers payant de la période'),
  'pilotage-clients-equipe': pilotage('clients-equipe', 'Clients et équipe de la période'),
  'rapport-ventes': {
    route: '/reports/sales',
    queryParams: { onglet: 'dashboard-ca' },
    droits: [{ action: 'access', sujet: 'rapport-ventes' }],
    libelle: 'Rapport des ventes de la période',
    periode: 'rapport',
  },
  'rapport-stock-alertes': rapportStock('stock-alerts', 'Alertes de stock'),
  'rapport-stock-valorisation': rapportStock('stock-valuation', 'Valorisation du stock'),
  'rapport-stock-abc': rapportStock('stock-abc', 'Analyse ABC du stock'),
  'rapport-fournisseurs': {
    route: '/reports/partners',
    queryParams: { onglet: 'supplier-performance' },
    droits: [{ action: 'access', sujet: 'rapport-partners' }],
    libelle: 'Qualité et délais des fournisseurs',
    periode: 'aucune',
  },
  'facturation-edition': facturation('edition', 'Facturer les tiers payants'),
  'facturation-factures': facturation('factures', 'Factures tiers payant'),
  differes: { route: '/differes', droits: [], libelle: 'Différés clients', periode: 'aucune' },
  'gestion-caisses': {
    route: '/mvt-caisse',
    queryParams: { onglet: 'gestion-caisse' },
    droits: [
      { action: 'access', sujet: 'mvt-caisse' },
      { action: 'display', sujet: 'mvt-caisse.gestion-caisse' },
    ],
    libelle: 'Gestion des caisses',
    periode: 'aucune',
  },
  'gestion-peremption': {
    route: '/gestion-peremption',
    droits: [{ action: 'access', sujet: 'peremptions' }],
    libelle: 'Gestion des péremptions',
    periode: 'aucune',
  },
};

/** Traduit la période affichée dans les paramètres que la cible sait lire. */
export function construireLienDetail(cible: CibleDetail, periode?: PeriodeDetail | null): LienDetail {
  const definition = CIBLES_DETAIL[cible];
  const queryParams: Record<string, string> = { ...(definition.queryParams ?? {}) };
  if (periode && definition.periode === 'pilotage') {
    Object.assign(queryParams, { periode: 'PERSONNALISEE', du: periode.du, au: periode.au });
  } else if (periode && definition.periode === 'rapport') {
    Object.assign(queryParams, { du: periode.du, au: periode.au });
  }
  return { route: definition.route, queryParams };
}
