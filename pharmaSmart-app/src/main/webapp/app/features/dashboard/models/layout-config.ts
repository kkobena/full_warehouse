import { DASHBOARD_CONFIG_VERSION, DashboardConfig, DashboardContextSettings, DashboardItem } from './dashboard.model';
import { parseContextSettings } from './period';

export interface ParsedConfig {
  config: DashboardConfig;
  /** Tuiles de l'ancien format (widget sans clé), écartées car elles n'affichaient rien. */
  legacyItemsDropped: number;
}

export function emptyConfig(): DashboardConfig {
  return { version: DASHBOARD_CONFIG_VERSION, items: [] };
}

/** Lit `layout_config`. Tolère l'absence, un JSON invalide et l'ancien format sans `widgetKey`. */
export function parseLayoutConfig(json: string | null | undefined): ParsedConfig {
  if (!json) {
    return { config: emptyConfig(), legacyItemsDropped: 0 };
  }
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { config: emptyConfig(), legacyItemsDropped: 0 };
  }
  const rawItems: unknown[] = Array.isArray((raw as { items?: unknown })?.items) ? (raw as { items: unknown[] }).items : [];
  const lus = rawItems.map(toItem).filter((item): item is DashboardItem => item !== null);
  const version = (raw as { version?: unknown })?.version;
  const items = typeof version === 'number' && version >= DASHBOARD_CONFIG_VERSION ? lus : versLignesFines(lus);
  const context = parseContextSettings((raw as { context?: unknown })?.context);
  return { config: { version: DASHBOARD_CONFIG_VERSION, items, context }, legacyItemsDropped: rawItems.length - items.length };
}

export function serializeLayoutConfig(items: DashboardItem[], context?: DashboardContextSettings): string {
  const config: DashboardConfig = { version: DASHBOARD_CONFIG_VERSION, items, context };
  return JSON.stringify(config);
}

function toItem(value: unknown): DashboardItem | null {
  const v = value as Partial<DashboardItem> | null;
  if (!v || typeof v.widgetKey !== 'string' || !v.widgetKey) {
    return null;
  }
  return {
    id: typeof v.id === 'string' && v.id ? v.id : newItemId(),
    x: toInt(v.x, 0),
    y: toInt(v.y, 0),
    w: toInt(v.w, 4),
    h: toInt(v.h, 3),
    widgetKey: v.widgetKey,
    title: typeof v.title === 'string' ? v.title : undefined,
    params: v.params && typeof v.params === 'object' ? { ...v.params } : undefined,
  };
}

function toInt(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.round(value)) : fallback;
}

/** Tuile qui, en format 3, n'occupe qu'une ligne de 40 px là où elle en occupait une de 80. */
const TUILES_COMPACTES = new Set(['bandeau-alertes']);

/**
 * Format 2 (lignes de 80 px) → format 3 (lignes de 40 px) : chaque ligne devient deux lignes, sauf une ligne occupée
 * seulement par des tuiles compactes (le bandeau d'alertes), qui n'en devient qu'une. Les tuiles en dessous remontent
 * d'autant ; les autres gardent leur taille à l'écran.
 */
export function versLignesFines<T extends { y: number; h: number; widgetKey: string }>(items: readonly T[]): T[] {
  const compacte = (item: T): boolean => TUILES_COMPACTES.has(item.widgetKey) && item.h === 1;
  const bas = items.reduce((max, item) => Math.max(max, item.y + item.h), 0);
  // depart[r] : première ligne fine de l'ancienne ligne r
  const depart = [0];
  for (let r = 0; r < bas; r++) {
    const occupants = items.filter(item => item.y <= r && r < item.y + item.h);
    const fine = occupants.length > 0 && occupants.every(compacte);
    depart.push(depart[r] + (fine ? 1 : 2));
  }
  return items.map(item => ({ ...item, y: depart[item.y], h: depart[item.y + item.h] - depart[item.y] }));
}

export function newItemId(): string {
  return `w-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Premier emplacement libre de la grille, en lisant de gauche à droite puis de haut en bas : une tuile ajoutée comble
 * un trou plutôt que de partir en bas de page. À défaut, sous la dernière tuile.
 */
export function trouverPlaceLibre(
  items: readonly { x: number; y: number; w: number; h: number }[],
  w: number,
  h: number,
  colonnes = 12,
): { x: number; y: number } {
  const largeur = Math.min(w, colonnes);
  const bas = items.reduce((max, i) => Math.max(max, i.y + i.h), 0);
  const chevauche = (x: number, y: number): boolean => items.some(i => x < i.x + i.w && x + largeur > i.x && y < i.y + i.h && y + h > i.y);
  for (let y = 0; y < bas; y++) {
    for (let x = 0; x + largeur <= colonnes; x++) {
      if (!chevauche(x, y)) {
        return { x, y };
      }
    }
  }
  return { x: 0, y: bas };
}
