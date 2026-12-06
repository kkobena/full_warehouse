import { InputSignal, OutputEmitterRef, Type } from '@angular/core';
import { CibleDetail } from 'app/shared/lien-detail/cibles-detail';

/**
 * Format de `layout_config`. 3 : lignes de grille de 40 px (au lieu de 80 en format 2), pour que le bandeau d'alertes
 * tienne sur une demi-ligne. Un format 2 est converti à la lecture (`versLignesFines`).
 */
export const DASHBOARD_CONFIG_VERSION = 3;

/** Une tuile de la grille : position GridStack + widget affiché. */
export interface DashboardItem {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  widgetKey: string;
  /** Titre personnalisé ; à défaut, le libellé du widget. */
  title?: string;
  params?: Record<string, string>;
}

/** Contenu de `dashboard_layout.layout_config` (format 3). */
export interface DashboardConfig {
  version: typeof DASHBOARD_CONFIG_VERSION;
  items: DashboardItem[];
  /** Période et rafraîchissement communs à toutes les tuiles ; absent = valeurs par défaut. */
  context?: DashboardContextSettings;
}

export type PeriodPreset =
  'TODAY' | 'YESTERDAY' | 'THIS_WEEK' | 'LAST_7_DAYS' | 'LAST_30_DAYS' | 'THIS_MONTH' | 'LAST_MONTH' | 'THIS_QUARTER' | 'THIS_YEAR';

/**
 * Période de comparaison des indicateurs : `AUTO` = la règle du serveur (même jour la semaine précédente, mois
 * précédent à date…), `PRECEDENTE` = la même durée juste avant, `N1` = les mêmes dates un an plus tôt.
 */
export type ComparaisonMode = 'AUTO' | 'PRECEDENTE' | 'N1';

export interface DashboardContextSettings {
  period: PeriodPreset;
  /** 0 = pas de rafraîchissement automatique. */
  refreshSeconds: number;
  /** Absent dans les tableaux de bord enregistrés avant son ajout : `AUTO`. */
  comparaison?: ComparaisonMode;
}

/** Bornes au format ISO `YYYY-MM-DD`, telles qu'attendues par l'API. */
export interface DateRange {
  start: string;
  end: string;
}

/** Visualisations proposées pour un widget de données. `HBAR` : barres horizontales. */
export type VizType = 'KPI' | 'LINE' | 'BAR' | 'HBAR' | 'PIE' | 'DOUGHNUT' | 'TABLE';

export const VIZ_LABELS: Record<VizType, string> = {
  KPI: 'Indicateur',
  LINE: 'Courbe',
  BAR: 'Barres',
  HBAR: 'Barres horizontales',
  PIE: 'Camembert',
  DOUGHNUT: 'Anneau',
  TABLE: 'Tableau',
};

export interface DataWidgetSpec {
  visualizations: VizType[];
  defaultViz: VizType;
  /** Le widget suit la période du dashboard ; sinon c'est un état à l'instant présent. */
  usesPeriod: boolean;
  /**
   * Colonnes d'un tableau tracées en graphique. À préciser dès que le tableau porte des mesures
   * d'échelles différentes (quantité et montant) : elles ne partagent jamais un axe.
   */
  chartColumns?: string[];
  /** Paramètres réglables dans la fenêtre de réglages, transmis au serveur. */
  params?: WidgetParamDef[];
  /** Sens dans lequel la variation est bonne : hausse par défaut. Une baisse des annulations est favorable. */
  sensFavorable?: 'HAUSSE' | 'BAISSE' | 'NEUTRE';
  /** Explication de la règle de calcul, affichée dans une infobulle (ⓘ) sur la tuile. */
  tooltip?: string;
  /**
   * Photographie qui bouge lentement (stock, encours) : le rafraîchissement automatique ne la recharge qu'au plus
   * toutes les 15 minutes. « Actualiser » la recharge toujours.
   */
  rafraichissementLent?: boolean;
  /** Tuile d'alerte : vide, c'est une bonne nouvelle (« Rien à signaler » en vert). */
  alerte?: boolean;
  /**
   * Base du montant de l'indicateur, affichée avec la devise. Ventes : TTC (le panier moyen est HT) ; stock et achats :
   * prix d'achat, TTC dans ce modèle. Absente quand elle n'a pas de sens (encaissements, encours) ou n'est pas connue.
   */
  base?: 'HT' | 'TTC';
}

/** Paramètre d'un widget de données ; sa valeur est stockée en texte dans `DashboardItem.params`. */
export interface WidgetParamDef {
  name: string;
  label: string;
  type: 'number' | 'choice';
  defaultValue: string;
  min?: number;
  max?: number;
  options?: { value: string; label: string }[];
}

/**
 * Paramètres de tuile gérés par le front, jamais envoyés au serveur : visualisation, texte des
 * widgets de mise en page, période propre, seuil d'alerte d'un indicateur.
 */
export const FRONT_ONLY_PARAMS = ['viz', 'text', 'periode', 'seuil', 'alerte'] as const;

/** Un indicateur passe en alerte au-dessous (stock, CA) ou au-dessus (créances) de son seuil. */
export type KpiAlertDirection = 'DESSOUS' | 'DESSUS';

// ── Réponse de GET /api/dashboard-widgets/{key} (cf. WidgetData.java) ──────────

export interface KpiSecondary {
  label: string;
  value: number | null;
  unit: string | null;
  /** Valeur sur la période comparée : l'évolution s'affiche sous la métrique. */
  previousValue?: number | null;
  /** Règle de calcul, en info-bulle sur le libellé. */
  description?: string | null;
}

/** Autre point de comparaison de la valeur (l'an dernier…) ; `valeur` nulle : rien à comparer. */
export interface KpiComparaison {
  libelle: string;
  valeur: number | null;
}

/** Une part de la valeur principale, pour la barre de répartition. */
export interface KpiPart {
  libelle: string;
  valeur: number;
}

export interface KpiData {
  kind: 'KPI';
  value: number | null;
  previousValue: number | null;
  unit: string | null;
  detail: string | null;
  /** À quoi la valeur est comparée ; absent : la période précédente de même durée. */
  previousLabel?: string | null;
  /** Métriques secondaires affichées sous la valeur principale (taux, comptages…). */
  secondary?: KpiSecondary[] | null;
  /** Objectif de la période : repère visuel, non utilisé pour l'alerte. */
  objective?: number | null;
  /** Comparaisons supplémentaires, sous l'évolution principale. */
  comparaisons?: KpiComparaison[] | null;
  /** Répartition de la valeur, affichée en barre à 100 %. */
  repartition?: KpiPart[] | null;
}

export interface SeriesData {
  kind: 'SERIES';
  labels: string[];
  series: { name: string; values: (number | null)[] }[];
  footer: string | null;
}

/**
 * `ecart` : un montant qui devrait être nul (écart de caisse) ; affiché comme un montant, signalé s'il ne l'est pas.
 * `priorite` : Urgent, Important ou Normal, affiché en pastille.
 */
export type ColumnType = 'string' | 'number' | 'amount' | 'percent' | 'date' | 'datetime' | 'ecart' | 'priorite';

export interface TableColumn {
  field: string;
  header: string;
  type: ColumnType;
}

/** Total affiché en bande au-dessus d'un tableau. */
export interface TableCompteur {
  libelle: string;
  valeur: number;
  ton: 'danger' | 'warning' | null;
  /** Type de colonne pour le format : nombre par défaut, `amount` pour un montant. */
  type?: ColumnType | null;
}

export interface TableData {
  kind: 'TABLE';
  columns: TableColumn[];
  rows: Record<string, unknown>[];
  footer: string | null;
  /** Totaux en tête du tableau, quand la liste n'en montre qu'une partie. */
  compteurs?: TableCompteur[] | null;
}

export type WidgetData = KpiData | SeriesData | TableData;

export type GridPosition = Pick<DashboardItem, 'id' | 'x' | 'y' | 'w' | 'h'>;

export type WidgetCategory = 'VENTES' | 'CAISSE' | 'STOCK' | 'ACHATS' | 'FINANCES' | 'CLIENTS' | 'MISE_EN_PAGE';

export const WIDGET_CATEGORY_LABELS: Record<WidgetCategory, string> = {
  VENTES: 'Ventes',
  CAISSE: 'Caisse',
  STOCK: 'Stock',
  ACHATS: 'Achats',
  FINANCES: 'Finances',
  CLIENTS: 'Clients',
  MISE_EN_PAGE: 'Mise en page',
};

/**
 * Contrat d'un composant de widget : la tuile lui passe son item et le mode édition. Un widget
 * éditable sur place (note, titre) émet ses nouveaux paramètres par `paramsChange` ; les autres
 * déclarent la sortie sans l'utiliser, la tuile s'y abonnant toujours.
 */
export interface WidgetComponent {
  item: InputSignal<DashboardItem>;
  editMode: InputSignal<boolean>;
  paramsChange: OutputEmitterRef<Record<string, string>>;
}

/** Déclaration front d'un widget. Son droit d'usage vient du backend (`widget.<key>`). */
export interface WidgetDefinition {
  key: string;
  label: string;
  description: string;
  category: WidgetCategory;
  icon: string;
  defaultSize: { w: number; h: number };
  /** Sans titre ni cadre : le widget occupe toute la tuile (titre de section). */
  frameless?: boolean;
  /** Présent pour un widget de données, servi par `/api/dashboard-widgets/{key}`. */
  data?: DataWidgetSpec;
  /** Écran qui explique le chiffre (lien « Détail » de l'en-tête) ; même table que les cartes de l'accueil. */
  detail?: CibleDetail;
  /**
   * Widget absorbé par un autre, qui en montre tout le contenu : il n'est plus proposé à l'ajout quand le remplaçant
   * l'est, mais s'affiche toujours dans un tableau de bord qui le contient.
   */
  remplacePar?: string;
  loadComponent: () => Promise<Type<WidgetComponent>>;
}

/** Un accueil au choix (`GET /api/dashboard-layouts/accueils`) : l'accueil classique, un tableau de bord en tuiles… */
export interface Accueil {
  layoutId: number;
  libelle: string;
  description: string | null;
  /** PHARMACIEN : accueil classique ; CUSTOM : tuiles. */
  componentKey: string | null;
  /** Tableau de bord de l'utilisateur (sa copie d'un modèle, ou le sien). */
  personnel: boolean;
  /** Celui qui s'affiche aujourd'hui. */
  actif: boolean;
}

/** Réponse de `GET /api/dashboard-widgets/allowed`. */
export interface AllowedWidget {
  key: string;
  licensed: boolean;
}

/** État d'une tuile au regard des droits de l'utilisateur. */
export type WidgetAvailability = 'OK' | 'NON_AUTORISE' | 'NON_SOUSCRIT' | 'INCONNU';

/** Une tuile cochée dans l'export PDF de l'accueil (`RequeteRapportAccueilDTO.TuileDemandeeDTO`). */
export interface TuileRapportAccueil {
  id: string;
  titre: string;
  /** Null pour une note ou le bandeau d'alertes. */
  visualisation: VizType | null;
  /** Période de la tuile (la sienne, ou celle de la barre) ; null pour une tuile hors période. */
  du: string | null;
  au: string | null;
  sensFavorable: 'HAUSSE' | 'BAISSE' | 'NEUTRE' | null;
  colonnesGraphe: string[] | null;
}

/** Une ligne du bandeau d'alertes, imprimée telle que l'écran l'affiche. */
export interface AlerteRapportAccueil {
  libelle: string;
  nombre: number;
  gravite: string;
  contexte: string | null;
}

/** Format de l'export de l'accueil : le suffixe de son point d'entrée. */
export type FormatExportAccueil = 'pdf' | 'xlsx';

/** Corps de `POST /api/dashboard-layouts/{id}/rapport/pdf` (ou `/xlsx`). */
export interface RequeteRapportAccueil {
  du: string;
  au: string;
  comparaison: ComparaisonMode;
  tuiles: TuileRapportAccueil[];
  alertes: AlerteRapportAccueil[] | null;
}
