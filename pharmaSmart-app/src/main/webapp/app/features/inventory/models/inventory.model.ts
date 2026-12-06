// Extended category types (10 types, extending the original 4)
export type InventoryCategoryType =
  'MAGASIN' | 'STORAGE' | 'RAYON' | 'FAMILLY' | 'PERIME' | 'ALERTE_PEREMPTION' | 'VENDU' | 'INVENDU' | 'SOUS_SEUIL' | 'EN_RUPTURE' | 'ABC';

export interface InventoryProgressRecord {
  inventoryId: number;
  totalLines: number;
  updatedLines: number;
  withGap: number;
  progressPercent: number;
}

export interface ImportLineErrorRecord {
  lineNumber: number;
  rawCode: string;
  rawQuantity: string;
  reason: string;
}

export interface ImportResultRecord {
  imported: number;
  ignored: number;
  rejected: number;
  errors: ImportLineErrorRecord[];
}

export interface BatchSyncResultRecord {
  saved: number;
  failed: number;
  failedIds: number[];
  /** Lignes rejetées pour comptage concurrent — à recharger, pas à rejouer */
  conflictedIds?: number[];
}

// For /api/store-inventory-lines/v2 response
export interface IInventoryLine {
  id?: number;
  produitId?: number;
  produitLibelle?: string;
  codeCip?: string;
  produitCip?: string;
  codeEanLabo?: string;
  quantityOnHand?: number;
  quantityInit?: number;
  gap?: number;
  prixAchat?: number;
  prixUni?: number;
  updated?: boolean;
  currentStock?: number;
  storeInventoryId?: number;
  storageId?: number;
  seuilMini?: number;
  lotCount?: number;
  classePareto?: string;
  /** Traçabilité : abréviation du compteur (null si non comptée) */
  countedBy?: string;
  /** Traçabilité : date du dernier comptage (ISO) */
  updatedAt?: string;
  /** Verrou optimiste : version lue, renvoyée à l'écriture (409 si périmée) */
  version?: number;
  /**
   * Champ client : la sauvegarde de cette ligne a échoué. Non renvoyé par le serveur.
   * La saisie étant écrite immédiatement et la grille n'étant plus rechargée à chaque
   * ligne, c'est le seul signal qui distingue une ligne comptée d'une ligne perdue.
   */
  saveFailed?: boolean;
}

export interface IInventoryLot {
  id?: number;
  storeInventoryLineId?: number;
  lotId?: number;
  numLot?: string;
  expiryDate?: string;
  quantityOnHand?: number;
  quantityInit?: number;
  gap?: number;
  updated?: boolean;
  lastUnitPrice?: number;
}

export interface IInventoryLotLine {
  /**
   * Identifiant du lot d'inventaire. Absent pour un produit du périmètre dépourvu de lot
   * (aucun lot, ou lots tous à zéro) : la saisie porte alors sur la ligne produit.
   */
  id?: number;
  storeInventoryLineId?: number;
  produitId?: number;
  produitCip?: string;
  produitLibelle?: string;
  numLot?: string;
  expiryDate?: string;
  quantityOnHand?: number;
  quantityInit?: number;
  gap?: number;
  updated?: boolean;
  classePareto?: string;
  /** Verrou optimiste de la ligne produit — renseigné pour les lignes sans lot */
  version?: number;
}

// Pending edit buffered locally before batch save
export interface PendingEdit {
  lineId: number;
  quantityOnHand: number;
}

// Filter for line query
export type InventoryLineFilter = 'NONE' | 'UPDATED' | 'NOT_UPDATED' | 'GAP' | 'GAP_NEGATIF' | 'GAP_POSITIF';

// Creation request
export interface StoreInventoryCreateRecord {
  inventoryCategory: InventoryCategoryType;
  description?: string;
  storage?: number;
  rayon?: number;
  famillyId?: number;
  dateFrom?: string;
  dateTo?: string;
  alerteJours?: number;
  classePareto?: string;
}

export interface InventoryCategoryInfo {
  value: InventoryCategoryType;
  label: string;
  icon: string;
  group: 'scope' | 'thematic';
  needsStorage?: boolean;
  needsRayon?: boolean;
  needsFamilly?: boolean;
  needsDateRange?: boolean;
  needsAlerteJours?: boolean;
  needsClassePareto?: boolean;
}

export const INVENTORY_CATEGORIES: InventoryCategoryInfo[] = [
  { value: 'MAGASIN', label: 'Inventaire global (magasin)', icon: 'fa-solid fa-building', group: 'scope' },
  {
    value: 'STORAGE',
    label: "Inventaire d'un emplacement",
    icon: 'fa-solid fa-box',
    group: 'scope',
    needsStorage: true,
  },
  {
    value: 'RAYON',
    label: "Inventaire d'un rayon",
    icon: 'fa-solid fa-table-cells-large',
    group: 'scope',
    needsStorage: true,
    needsRayon: true,
  },
  {
    value: 'FAMILLY',
    label: "Inventaire d'une famille",
    icon: 'fa-solid fa-tags',
    group: 'scope',
    needsFamilly: true,
  },
  {
    value: 'PERIME',
    label: 'Produits périmés',
    icon: 'fa-solid fa-triangle-exclamation',
    group: 'thematic',
  },
  {
    value: 'ALERTE_PEREMPTION',
    label: 'Alerte péremption',
    icon: 'fa-solid fa-clock',
    group: 'thematic',
    needsAlerteJours: true,
  },
  {
    value: 'VENDU',
    label: 'Produits vendus (période)',
    icon: 'fa-solid fa-cart-shopping',
    group: 'thematic',
    needsDateRange: true,
  },
  {
    value: 'INVENDU',
    label: 'Produits invendus (période)',
    icon: 'fa-solid fa-inbox',
    group: 'thematic',
    needsDateRange: true,
  },
  {
    value: 'SOUS_SEUIL',
    label: 'Stock sous seuil minimum',
    icon: 'fa-solid fa-arrow-down',
    group: 'thematic',
  },
  { value: 'EN_RUPTURE', label: 'Rupture de stock', icon: 'fa-solid fa-ban', group: 'thematic' },
  {
    value: 'ABC',
    label: 'Classification ABC (Pareto)',
    icon: 'fa-solid fa-chart-bar',
    group: 'thematic',
    needsClassePareto: true,
  },
];

export const LINE_FILTERS = [
  { value: 'NONE', label: 'Tous' },
  { value: 'NOT_UPDATED', label: 'A compter' },
  { value: 'UPDATED', label: 'Comptés' },
  { value: 'GAP', label: 'Avec écart' },
  { value: 'GAP_NEGATIF', label: 'Écart négatif' },
  { value: 'GAP_POSITIF', label: 'Écart positif' },
];

/**
 * Filtres qui exposent l'écart, donc le stock théorique : réservés au privilège
 * pr-voir-stock-inventaire. Sans lui, filtrer « avec écart » suffirait à déduire
 * le stock que le mode aveugle masque dans la grille.
 */
export const GAP_LINE_FILTERS: InventoryLineFilter[] = ['GAP', 'GAP_NEGATIF', 'GAP_POSITIF'];

export const isGapLineFilter = (filter: InventoryLineFilter): boolean => GAP_LINE_FILTERS.includes(filter);

/** Options proposées à l'opérateur : sans le privilège, les filtres d'écart sautent */
export const lineFiltersFor = (blindMode: boolean): typeof LINE_FILTERS =>
  blindMode ? LINE_FILTERS.filter(f => !isGapLineFilter(f.value as InventoryLineFilter)) : LINE_FILTERS;

export interface InventoryEvent {
  type: InventoryEventType;
  payload?: any;
  seq: number;
}

export type InventoryEventType =
  | 'INVENTORY_CREATED'
  | 'INVENTORY_CLOSED'
  | 'INVENTORY_DELETED'
  | 'LINES_LOADED'
  | 'LINE_EDITED'
  | 'BATCH_SAVED'
  | 'BATCH_SAVE_ERROR'
  | 'IMPORT_COMPLETED'
  | 'PROGRESS_UPDATED'
  | 'LINE_SAVED'
  | 'LINE_SAVE_ERROR'
  /** Des comptages sont arrivés d'un autre poste/mobile depuis le dernier rafraîchissement */
  | 'REMOTE_COUNTS_DETECTED';
