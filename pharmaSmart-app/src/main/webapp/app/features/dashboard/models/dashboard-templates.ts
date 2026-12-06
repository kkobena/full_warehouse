import { AllowedWidget, DashboardContextSettings, DashboardItem } from './dashboard.model';
import { newItemId, versLignesFines } from './layout-config';
import { findWidgetDefinition } from '../widgets/widget-registry';

export interface DashboardTemplate {
  key: string;
  label: string;
  description: string;
  icon: string;
  context: DashboardContextSettings;
  items: Omit<DashboardItem, 'id'>[];
}

/**
 * Points de départ, qui reprennent les tableaux de bord historiques. Ils ne sont pas en base :
 * choisir un modèle ouvre un nouveau dashboard, que l'utilisateur modifie puis enregistre.
 */
const MODELES_LIGNES_80: readonly DashboardTemplate[] = [
  {
    key: 'pharmacien',
    label: 'Pilotage officine',
    description: 'Pour un grand écran : alertes, activité, achats, stock, journée, ventes, créances',
    icon: 'fa-solid fa-chart-line',
    // Même contenu que le tableau de bord système « Pilotage officine » (V2.1.87__dashboard_regroupements.sql)
    context: { period: 'TODAY', refreshSeconds: 300 },
    items: [
      { widgetKey: 'bandeau-alertes', x: 0, y: 0, w: 12, h: 1 },
      { widgetKey: 'synthese-activite', x: 0, y: 1, w: 6, h: 2 },
      { widgetKey: 'synthese-achats', x: 6, y: 1, w: 3, h: 2 },
      { widgetKey: 'sante-stock', x: 9, y: 1, w: 3, h: 2 },
      { widgetKey: 'a-faire', x: 0, y: 3, w: 5, h: 4 },
      { widgetKey: 'caisses-du-jour', x: 5, y: 3, w: 7, h: 4 },
      { widgetKey: 'top-produits', x: 0, y: 7, w: 6, h: 5 },
      { widgetKey: 'ca-evolution', x: 6, y: 7, w: 6, h: 5 },
      { widgetKey: 'peremptions', x: 0, y: 12, w: 6, h: 2 },
      { widgetKey: 'creances-par-organisme', x: 0, y: 14, w: 6, h: 5 },
      { widgetKey: 'differes-a-relancer', x: 6, y: 12, w: 6, h: 7 },
    ],
  },
  {
    key: 'pharmacien-compact',
    label: 'Pilotage compact',
    description: 'Pour un portable : la synthèse en une tuile, puis les priorités',
    icon: 'fa-solid fa-desktop',
    context: { period: 'TODAY', refreshSeconds: 300 },
    items: [
      { widgetKey: 'bandeau-alertes', x: 0, y: 0, w: 12, h: 1 },
      { widgetKey: 'synthese-activite', x: 0, y: 1, w: 6, h: 2 },
      { widgetKey: 'synthese-achats', x: 6, y: 1, w: 3, h: 2 },
      { widgetKey: 'sante-stock', x: 9, y: 1, w: 3, h: 2 },
      { widgetKey: 'a-faire', x: 0, y: 3, w: 6, h: 4 },
      { widgetKey: 'caisses-du-jour', x: 6, y: 3, w: 6, h: 4 },
      { widgetKey: 'peremptions', x: 0, y: 7, w: 6, h: 2 },
      { widgetKey: 'top-produits', x: 0, y: 9, w: 6, h: 4 },
      { widgetKey: 'differes-a-relancer', x: 6, y: 7, w: 6, h: 6 },
    ],
  },
  {
    key: 'caisse',
    label: 'Ma caisse',
    description: 'Caisse, encaissements, dernières ventes, différés',
    icon: 'fa-solid fa-wallet',
    context: { period: 'TODAY', refreshSeconds: 300 },
    items: [
      { widgetKey: 'ma-caisse', x: 0, y: 0, w: 6, h: 2 },
      { widgetKey: 'livraisons-du-jour', x: 6, y: 0, w: 6, h: 3 },
      { widgetKey: 'mes-ventes-recentes', x: 0, y: 2, w: 6, h: 6 },
      { widgetKey: 'differes-a-relancer', x: 6, y: 3, w: 6, h: 5 },
    ],
  },
  {
    key: 'stock',
    label: 'Stock et achats',
    description: 'Alertes, achats, stock, péremptions, réapprovisionnement, fournisseurs',
    icon: 'fa-solid fa-box',
    // Même contenu que le tableau de bord système « Stock et achats » (V2.1.87__dashboard_regroupements.sql)
    context: { period: 'THIS_MONTH', refreshSeconds: 0 },
    items: [
      { widgetKey: 'bandeau-alertes', x: 0, y: 0, w: 12, h: 1 },
      { widgetKey: 'synthese-achats', x: 0, y: 1, w: 3, h: 2 },
      { widgetKey: 'sante-stock', x: 3, y: 1, w: 3, h: 2 },
      { widgetKey: 'peremptions', x: 6, y: 1, w: 6, h: 2 },
      { widgetKey: 'suggestions-reappro', x: 0, y: 3, w: 6, h: 6 },
      { widgetKey: 'achats-par-fournisseur', x: 6, y: 3, w: 6, h: 6 },
      { widgetKey: 'rotation-stock', x: 0, y: 9, w: 6, h: 2 },
      { widgetKey: 'stock-dormant', x: 6, y: 9, w: 6, h: 4 },
    ],
  },
];

/** Tuiles du modèle que l'utilisateur a le droit de voir ; un widget interdit en est retiré. */
// Écrits en lignes de 80 px, comme les tableaux de bord système en base : même conversion qu'à leur lecture
export const DASHBOARD_TEMPLATES: readonly DashboardTemplate[] = MODELES_LIGNES_80.map(modele => ({
  ...modele,
  items: versLignesFines(modele.items),
}));

export function instantiateTemplate(template: DashboardTemplate, allowed: readonly AllowedWidget[]): DashboardItem[] {
  return template.items
    .filter(item => findWidgetDefinition(item.widgetKey) && allowed.some(a => a.key === item.widgetKey))
    .map(item => ({ ...item, id: newItemId() }));
}

export interface ApercuTuile {
  key: string;
  libelle: string;
  /** Position et taille en % du cadre de l'aperçu. */
  gauche: number;
  haut: number;
  largeur: number;
  hauteur: number;
}

/** Aperçu miniature d'un modèle : chaque tuile à sa place, en proportion de la grille. */
export function calculerApercu(template: DashboardTemplate, colonnes = 12): ApercuTuile[] {
  const lignes = Math.max(1, ...template.items.map(item => item.y + item.h));
  return template.items.map(item => ({
    key: `${item.widgetKey}-${item.x}-${item.y}`,
    libelle: findWidgetDefinition(item.widgetKey)?.label ?? item.widgetKey,
    gauche: (item.x * 100) / colonnes,
    haut: (item.y * 100) / lignes,
    largeur: (item.w * 100) / colonnes,
    hauteur: (item.h * 100) / lignes,
  }));
}
