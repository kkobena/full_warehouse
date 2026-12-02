import { AllowedWidget, DashboardContextSettings, DashboardItem } from './dashboard.model';
import { newItemId } from './layout-config';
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
export const DASHBOARD_TEMPLATES: readonly DashboardTemplate[] = [
  {
    key: 'pharmacien',
    label: 'Pilotage officine',
    description: 'Pour un grand écran : alertes, 4 indicateurs, journée, ventes, stock',
    icon: 'pi pi-chart-line',
    // Même contenu que le tableau de bord système « Pilotage officine » (V2.1.86__accueil_au_choix.sql)
    context: { period: 'TODAY', refreshSeconds: 300 },
    items: [
      { widgetKey: 'bandeau-alertes', x: 0, y: 0, w: 12, h: 1 },
      { widgetKey: 'ca-net', x: 0, y: 1, w: 3, h: 2 },
      { widgetKey: 'marge-brute', x: 3, y: 1, w: 3, h: 2 },
      { widgetKey: 'panier-moyen', x: 6, y: 1, w: 3, h: 2 },
      { widgetKey: 'ca-vs-n1', x: 9, y: 1, w: 3, h: 2 },
      { widgetKey: 'a-faire', x: 0, y: 3, w: 5, h: 4 },
      { widgetKey: 'caisses-du-jour', x: 5, y: 3, w: 7, h: 4 },
      { widgetKey: 'top-produits', x: 0, y: 7, w: 6, h: 5 },
      { widgetKey: 'modes-reglement', x: 6, y: 7, w: 3, h: 5 },
      { widgetKey: 'ventes-par-type', x: 9, y: 7, w: 3, h: 5 },
      { widgetKey: 'ca-evolution', x: 0, y: 12, w: 8, h: 4 },
      { widgetKey: 'achats-periode', x: 8, y: 12, w: 4, h: 2 },
      { widgetKey: 'commandes-en-cours', x: 8, y: 14, w: 4, h: 2 },
      { widgetKey: 'peremptions', x: 0, y: 16, w: 6, h: 4 },
      { widgetKey: 'stock-dormant', x: 6, y: 16, w: 6, h: 4 },
      { widgetKey: 'stock-valorise', x: 0, y: 20, w: 3, h: 2 },
      { widgetKey: 'differes-encours', x: 3, y: 20, w: 3, h: 2 },
      { widgetKey: 'creances-tp', x: 6, y: 20, w: 6, h: 4 },
    ],
  },
  {
    key: 'pharmacien-compact',
    label: 'Pilotage compact',
    description: 'Pour un portable : la synthèse en une tuile, puis les priorités',
    icon: 'pi pi-desktop',
    context: { period: 'TODAY', refreshSeconds: 300 },
    items: [
      { widgetKey: 'bandeau-alertes', x: 0, y: 0, w: 12, h: 1 },
      { widgetKey: 'synthese-activite', x: 0, y: 1, w: 4, h: 3 },
      { widgetKey: 'a-faire', x: 4, y: 1, w: 8, h: 3 },
      { widgetKey: 'caisses-du-jour', x: 0, y: 4, w: 6, h: 4 },
      { widgetKey: 'top-produits', x: 6, y: 4, w: 6, h: 4 },
      { widgetKey: 'peremptions', x: 0, y: 8, w: 6, h: 4 },
      { widgetKey: 'differes-encours', x: 6, y: 8, w: 6, h: 2 },
      { widgetKey: 'commandes-en-cours', x: 6, y: 10, w: 6, h: 2 },
    ],
  },
  {
    key: 'caisse',
    label: 'Ma caisse',
    description: 'Caisse, encaissements, dernières ventes, différés',
    icon: 'pi pi-wallet',
    context: { period: 'TODAY', refreshSeconds: 300 },
    items: [
      { widgetKey: 'ma-caisse', x: 0, y: 0, w: 4, h: 2 },
      { widgetKey: 'mes-encaissements', x: 4, y: 0, w: 4, h: 4 },
      { widgetKey: 'livraisons-du-jour', x: 8, y: 0, w: 4, h: 4 },
      { widgetKey: 'mes-ventes-recentes', x: 0, y: 4, w: 6, h: 5 },
      { widgetKey: 'differes-a-relancer', x: 6, y: 4, w: 6, h: 5 },
    ],
  },
  {
    key: 'stock',
    label: 'Stock et achats',
    description: 'Alertes, péremptions, commandes, fournisseurs',
    icon: 'pi pi-box',
    // Même contenu que le tableau de bord système « Stock et achats » (V2.1.86__accueil_au_choix.sql)
    context: { period: 'THIS_MONTH', refreshSeconds: 0 },
    items: [
      { widgetKey: 'bandeau-alertes', x: 0, y: 0, w: 12, h: 1 },
      { widgetKey: 'commandes-en-cours', x: 0, y: 1, w: 3, h: 2 },
      { widgetKey: 'achats-periode', x: 3, y: 1, w: 3, h: 2 },
      { widgetKey: 'alertes-stock', x: 6, y: 1, w: 6, h: 3 },
      { widgetKey: 'peremptions', x: 0, y: 3, w: 6, h: 4 },
      { widgetKey: 'rotation-stock', x: 6, y: 4, w: 6, h: 4 },
      { widgetKey: 'suggestions-reappro', x: 0, y: 7, w: 6, h: 5 },
      { widgetKey: 'performance-fournisseurs', x: 6, y: 8, w: 6, h: 4 },
    ],
  },
];

/** Tuiles du modèle que l'utilisateur a le droit de voir ; un widget interdit en est retiré. */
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
