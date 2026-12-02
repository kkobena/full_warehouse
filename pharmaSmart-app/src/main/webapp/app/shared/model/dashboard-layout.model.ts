/**
 * Dashboard Scope Enumeration
 */
export enum DashboardScope {
  PRIVATE = 'PRIVATE',
  SHARED = 'SHARED',
  PUBLIC = 'PUBLIC',
}

/**
 * Dashboard Layout Interface
 *
 * Le contenu de `layoutConfig` (grille de widgets) est décrit dans
 * `features/dashboard/models/dashboard.model.ts` ; ses formats (2 : lignes de 80 px, 3 : lignes de 40 px) et la
 * conversion à la lecture dans docs/PLAN-TABLEAU-DE-BORD-ACCUEIL.md, « Format de `layout_config` ».
 */
export interface IDashboardLayout {
  id?: number;
  /**
   * Nom du layout.
   * Si isRoute=true : contient la route Angular (ex: /sales-home/prevente).
   * Si isRoute=false : nom d'affichage du layout.
   */
  name?: string;
  description?: string;
  userId?: number;
  userLogin?: string;
  /** Rôles auxquels ce layout est assigné (many-to-many via dashboard_layout_authority). */
  authorityNames?: string[];
  scope?: DashboardScope;
  isDefault?: boolean;
  /** Tableau de bord système dont celui-ci est la copie personnelle (« Revenir au modèle d'origine »). */
  modeleId?: number | null;
  /**
   * Si true : name est une route Angular → HomeComponent redirige.
   * Si false : componentKey détermine le composant.
   */
  isRoute?: boolean;
  /**
   * Clé de dispatch Angular — composant à rendre (ignorée si isRoute=true).
   * Valeurs : 'PHARMACIEN' | 'CAISSIER' | 'COMMANDE' | 'ROUTE' | 'CUSTOM' (dashboard personnalisable)
   * Indépendant du rôle : un nouveau rôle peut réutiliser un composant existant.
   */
  componentKey?: string;
  layoutConfig?: string; // JSON string (null si isRoute=true)
  createdAt?: Date;
  updatedAt?: Date;
}
