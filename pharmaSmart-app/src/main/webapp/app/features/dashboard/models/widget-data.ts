import { formatCurrency, formatDateFR, formatDecimal, formatNumber } from 'app/shared/utils/format-utils';
import {
  ColumnType,
  DashboardItem,
  DataWidgetSpec,
  KpiData,
  KpiPart,
  KpiSecondary,
  SeriesData,
  TableData,
  VizType,
  WidgetData,
} from './dashboard.model';

const NUMERIC: ColumnType[] = ['number', 'amount', 'percent', 'ecart'];

/** Visualisation d'une tuile : celle choisie sur la tuile si le widget la propose, sinon celle par défaut du widget. */
export function lireVisualisation(item: DashboardItem, spec: DataWidgetSpec | undefined): VizType {
  const choisie = item.params?.['viz'] as VizType | undefined;
  return choisie && spec?.visualizations.includes(choisie) ? choisie : (spec?.defaultViz ?? 'TABLE');
}

/** Un même résultat s'affiche en graphique ou en tableau : ces conversions font le pont. */
export function toSeries(data: WidgetData, chartColumns?: string[]): SeriesData | null {
  if (data.kind === 'SERIES') {
    return data;
  }
  if (data.kind !== 'TABLE') {
    return null;
  }
  const labelColumn = data.columns.find(c => c.type === 'string');
  const valueColumns = data.columns.filter(c => NUMERIC.includes(c.type) && (!chartColumns || chartColumns.includes(c.field)));
  if (!labelColumn || valueColumns.length === 0) {
    return null;
  }
  return {
    kind: 'SERIES',
    labels: data.rows.map(r => String(r[labelColumn.field] ?? '')),
    series: valueColumns.map(c => ({ name: c.header, values: data.rows.map(r => toNumber(r[c.field])) })),
    footer: data.footer,
  };
}

export function toTable(data: WidgetData, valueType: ColumnType = 'number'): TableData | null {
  if (data.kind === 'TABLE') {
    return data;
  }
  if (data.kind !== 'SERIES') {
    return null;
  }
  return {
    kind: 'TABLE',
    columns: [
      { field: '_label', header: '', type: 'string' },
      ...data.series.map((s, i) => ({ field: `s${i}`, header: s.name, type: valueType })),
    ],
    rows: data.labels.map((label, row) => {
      const cells: Record<string, unknown> = { _label: label };
      data.series.forEach((s, i) => (cells[`s${i}`] = s.values[row]));
      return cells;
    }),
    footer: data.footer,
  };
}

export function isEmpty(data: WidgetData): boolean {
  switch (data.kind) {
    case 'KPI':
      return false;
    case 'SERIES':
      return data.labels.length === 0 || data.series.every(s => s.values.every(v => !v));
    case 'TABLE':
      return data.rows.length === 0;
  }
}

/** Alerte d'un indicateur au regard du seuil réglé sur sa tuile ; null sans seuil ou hors alerte. */
export function kpiAlert(value: number | null, params: Record<string, string> | undefined): string | null {
  const raw = params?.['seuil'];
  if (value == null || raw == null || raw === '' || Number.isNaN(Number(raw))) {
    return null;
  }
  const seuil = Number(raw);
  if (params?.['alerte'] === 'DESSUS') {
    return value > seuil ? `Au-dessus du seuil (${formatCurrency(seuil)})` : null;
  }
  return value < seuil ? `Sous le seuil (${formatCurrency(seuil)})` : null;
}

/** Évolution en % par rapport à la période précédente ; null si elle n'a pas de sens. */
export function evolutionPct(kpi: KpiData): number | null {
  return ecartPct(kpi.value, kpi.previousValue);
}

/** Évolution de `valeur` par rapport à `reference`, en % ; nulle quand il n'y a rien à comparer. */
export function ecartPct(valeur: number | null | undefined, reference: number | null | undefined): number | null {
  if (valeur == null || reference == null || reference === 0) {
    return null;
  }
  return ((valeur - reference) * 100) / Math.abs(reference);
}

export interface PartAffichee {
  libelle: string;
  valeur: number;
  /** Part du total, en %. */
  pct: number;
  pctLabel: string;
  /** La valeur elle-même : montant si l'indicateur est en devise, nombre sinon. */
  valeurLabel: string;
}

/**
 * Parts strictement positives, avec leur poids dans le total ; vide quand le total est nul. `unit` : celle de
 * l'indicateur, qui dit si les parts sont des montants.
 */
export function partsEnPourcentage(parts: KpiPart[] | null | undefined, unit?: string | null): PartAffichee[] {
  const positives = (parts ?? []).filter(p => p.valeur > 0);
  const total = positives.reduce((somme, p) => somme + p.valeur, 0);
  if (total <= 0) {
    return [];
  }
  return positives.map(p => {
    const pct = (p.valeur * 100) / total;
    return {
      libelle: p.libelle,
      valeur: p.valeur,
      pct,
      pctLabel: `${formatDecimal(pct, 0)} %`,
      valeurLabel: unit && isMonetary(unit) ? formatCurrency(p.valeur) : formatNumber(Math.round(p.valeur)),
    };
  });
}

/** Valeur d'un indicateur : montant sans décimale, « — » quand il n'y a rien à afficher. */
export function formatKpiValue(value: number | null | undefined, unit?: string | null): string {
  if (value == null) return '—';
  // Une rotation de 2,16× ne s'arrondit pas à « 2 » ; un montant, si.
  if (unit === '×' || unit === '%') return formatDecimal(value, 1);
  return formatCurrency(value);
}

/**
 * Formatte la valeur d'une métrique secondaire.
 * — `%` : une décimale (ex. « 12,5 % »)
 * — unité monétaire (FCFA, €…) : `formatCurrency` (l'unité est intégrée)
 * — autre unité : entier + unité
 * — sans unité : entier formaté
 */
export function formatSecondaryValue(s: KpiSecondary): string {
  if (s.value == null) return '—';
  const unit = s.unit;
  if (unit === '%') return `${formatDecimal(s.value, 1)} %`;
  // Un multiple (rotation) : 2,2× se lit, « 2 × » trompe
  if (unit === '×') return `${formatDecimal(s.value, 1)}×`;
  if (unit && isMonetary(unit)) return formatCurrency(s.value);
  const num = formatNumber(Math.round(s.value));
  return unit ? `${num} ${unit}` : num;
}

const MONETARY_UNITS = new Set(['FCFA', '€', '$', 'XOF', 'EUR', 'USD']);

function isMonetary(unit: string): boolean {
  return MONETARY_UNITS.has(unit);
}

/** Évolution signée à une décimale : « +12,5 % ». */
export function formatEvolution(pct: number): string {
  return `${pct > 0 ? '+' : ''}${formatDecimal(pct, 1)} %`;
}

/**
 * Convertit la chaîne kpi-detail en HTML : les valeurs numériques (montants, pourcentages, comptages)
 * sont enveloppées dans `<strong>` pour ressortir visuellement.
 * Le résultat est sûr : seule la balise `<strong>` est ajoutée, le texte lui-même est laissé intact.
 */
const KPI_NUM_RE = /(\d[\d  ]{0,10}(?:,\d+)?(?:\s*(?:%|FCFA|€|XOF|EUR|USD))?)/g;
export function kpiDetailHtml(text: string): string {
  return text.replace(KPI_NUM_RE, '<strong>$1</strong>');
}

export function formatCell(value: unknown, type: ColumnType): string {
  if (value == null || value === '') {
    return '';
  }
  switch (type) {
    case 'number':
      return formatNumber(Number(value));
    case 'amount':
      return formatCurrency(Number(value));
    case 'ecart':
      // Le signe dit le sens de l'écart : « + » pour un excédent, le « − » d'un manquant vient du nombre
      return (Number(value) > 0 ? '+' : '') + formatCurrency(Number(value));
    case 'percent':
      return `${formatDecimal(Number(value), 1)} %`;
    case 'date':
      return formatDateFR(String(value));
    case 'datetime':
      return formatDateTime(String(value));
    default:
      return String(value);
  }
}

/** Heure seule pour aujourd'hui, date et heure sinon. */
function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  const time = date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  return date.toDateString() === new Date().toDateString()
    ? time
    : `${date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })} ${time}`;
}

function toNumber(value: unknown): number | null {
  const n = Number(value);
  return value == null || Number.isNaN(n) ? null : n;
}
