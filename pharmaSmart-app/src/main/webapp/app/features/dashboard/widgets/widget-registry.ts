import { DataWidgetSpec, VizType, WidgetCategory, WidgetComponent, WidgetDefinition, WidgetParamDef } from '../models/dashboard.model';
import { CibleDetail } from 'app/shared/lien-detail/cibles-detail';
import { Type } from '@angular/core';

/**
 * Widgets que le front sait afficher. Un widget n'est proposé que s'il figure ici ET dans la
 * réponse de `/api/dashboard-widgets/allowed` : la clé doit correspondre au `nav_item`
 * `widget.<key>` créé par migration, et, pour un widget de données, à un WidgetDataProvider.
 */
const dataWidget = (): Promise<Type<WidgetComponent>> => import('./data-widget/data-widget.component').then(m => m.DataWidgetComponent);

const KPI: VizType[] = ['KPI'];
/** Parts d'un tout : barres par défaut, plus lisibles qu'un camembert dès quatre parts. */
const PARTS: VizType[] = ['HBAR', 'BAR', 'DOUGHNUT', 'PIE', 'TABLE'];

function data(
  key: string,
  label: string,
  description: string,
  category: WidgetCategory,
  icon: string,
  size: [number, number],
  spec: DataWidgetSpec,
): WidgetDefinition {
  // `size` en lignes de 80 px (la lecture la plus parlante) ; la grille compte en lignes de 40 px
  return { key, label, description, category, icon, defaultSize: { w: size[0], h: size[1] * 2 }, data: spec, loadComponent: dataWidget };
}

const kpi = (usesPeriod: boolean, sensFavorable: 'HAUSSE' | 'BAISSE' | 'NEUTRE' = 'HAUSSE', tooltip?: string): DataWidgetSpec => ({
  visualizations: KPI,
  defaultViz: 'KPI',
  usesPeriod,
  sensFavorable,
  tooltip,
});
const table = (usesPeriod: boolean, params?: WidgetParamDef[]): DataWidgetSpec => ({
  visualizations: ['TABLE'],
  defaultViz: 'TABLE',
  usesPeriod,
  params,
});

/** Nombre de lignes : mêmes bornes que celles appliquées par le serveur (WidgetPeriods.intParam). */
const limite = (defaultValue: number, max: number): WidgetParamDef => ({
  name: 'limite',
  label: 'Nombre de lignes',
  type: 'number',
  defaultValue: String(defaultValue),
  min: 1,
  max,
});
const TRI: WidgetParamDef = {
  name: 'tri',
  label: 'Classer par',
  type: 'choice',
  defaultValue: 'montant',
  options: [
    { value: 'montant', label: 'Montant' },
    { value: 'quantite', label: 'Quantité' },
  ],
};

const DEFINITIONS: readonly WidgetDefinition[] = [
  // ── Ventes ────────────────────────────────────────────────────────────────
  data(
    'ca-net',
    'CA net',
    "Chiffre d'affaires net et son évolution",
    'VENTES',
    'fa-solid fa-cart-shopping',
    [3, 2],
    kpi(true, 'HAUSSE', 'CA net = somme des ventes TTC, hors annulations. La comparaison porte sur la même durée juste avant la période.'),
  ),
  data(
    'ca-vs-n1',
    "CA comparé à l'an dernier",
    "CA de la période et des mêmes dates de l'an dernier",
    'VENTES',
    'fa-solid fa-calendar',
    [3, 2],
    kpi(true, 'HAUSSE', "Compare le CA de la période aux mêmes dates de l'an dernier : neutralise les effets saisonniers."),
  ),
  data(
    'marge-brute',
    'Marge brute',
    'Marge sur le CA net, et son taux',
    'VENTES',
    'fa-solid fa-percent',
    [3, 2],
    kpi(true, 'HAUSSE', "Marge brute = CA net − coût d'achat des articles vendus. Le taux = marge ÷ CA net."),
  ),
  data(
    'panier-moyen',
    'Panier moyen',
    'Montant HT moyen par vente',
    'VENTES',
    'fa-solid fa-bag-shopping',
    [3, 2],
    kpi(true, 'HAUSSE', 'Montant HT moyen par acte de vente : CA net ÷ nombre de ventes (hors annulations).'),
  ),
  data(
    'ventes-annulees',
    'Ventes annulées',
    'Montant et nombre de ventes annulées',
    'VENTES',
    'fa-solid fa-ban',
    [3, 2],
    kpi(true, 'BAISSE', "Total des ventes annulées sur la période : montant et nombre d'actes. Une baisse est favorable."),
  ),
  data(
    'synthese-activite',
    'Activité',
    "CA comparé à la période et à l'an dernier, marge, panier, comptant / tiers payant",
    'VENTES',
    'fa-solid fa-chart-line',
    [6, 2],
    kpi(
      true,
      'HAUSSE',
      "CA net TTC comparé à la période de référence et aux mêmes dates l'an dernier ; marge brute, taux, panier HT, nombre de ventes, annulations, et part comptant / tiers payant (le dépôt, hors CA, est cité à part).",
    ),
  ),
  data(
    'ca-evolution',
    'Évolution du CA',
    'CA au fil de la période, comparé à la période précédente',
    'VENTES',
    'fa-solid fa-chart-line',
    [8, 4],
    {
      visualizations: ['LINE', 'BAR', 'TABLE'],
      defaultViz: 'LINE',
      usesPeriod: true,
    },
  ),
  data('ventes-par-type', 'Ventes par type', 'Comptant, tiers payant, dépôt', 'VENTES', 'fa-solid fa-chart-pie', [4, 4], {
    visualizations: PARTS,
    defaultViz: 'DOUGHNUT',
    usesPeriod: true,
  }),
  data('modes-reglement', 'Modes de règlement', 'Montants encaissés par mode', 'VENTES', 'fa-solid fa-credit-card', [4, 4], {
    visualizations: PARTS,
    defaultViz: 'HBAR',
    usesPeriod: true,
  }),
  data('top-produits', 'Meilleures ventes', 'Produits les plus vendus en valeur', 'VENTES', 'fa-regular fa-star', [6, 5], {
    visualizations: ['TABLE', 'HBAR'],
    defaultViz: 'TABLE',
    usesPeriod: true,
    chartColumns: ['montant'],
    params: [limite(10, 50), TRI],
  }),

  data('ventes-par-tiers-payant', 'Ventes par tiers payant', 'Montants facturés par organisme', 'VENTES', 'fa-solid fa-id-card', [4, 5], {
    visualizations: ['TABLE', 'HBAR', 'DOUGHNUT'],
    defaultViz: 'TABLE',
    usesPeriod: true,
    params: [limite(10, 50)],
  }),
  data('pareto-produits', 'Pareto 20/80', 'Les produits qui font 80 % des ventes', 'VENTES', 'fa-solid fa-arrow-down-wide-short', [6, 5], {
    visualizations: ['TABLE', 'HBAR'],
    defaultViz: 'TABLE',
    usesPeriod: true,
    chartColumns: ['total'],
    params: [TRI],
  }),

  // ── Caisse ────────────────────────────────────────────────────────────────
  data(
    'caisses-du-jour',
    'Caisses et encaissements',
    "Encaissements du jour par mode, puis les caisses ouvertes et celles fermées aujourd'hui, avec l'écart au billetage",
    'CAISSE',
    'fa-solid fa-wallet',
    [6, 4],
    table(false),
  ),
  data(
    'ma-caisse',
    'Ma caisse',
    'Espèces théoriques, encaissements de ma session et leur répartition par mode',
    'CAISSE',
    'fa-solid fa-wallet',
    [6, 2],
    kpi(
      false,
      'NEUTRE',
      "Espèces théoriques = cumul des entrées − cumul des sorties depuis l'ouverture de la caisse. En dessous, ce que la session a encaissé, par mode.",
    ),
  ),
  data('mes-encaissements', 'Mes encaissements', 'Encaissements de ma session, par mode', 'CAISSE', 'fa-solid fa-money-bill', [4, 4], {
    visualizations: PARTS,
    defaultViz: 'HBAR',
    usesPeriod: false,
  }),
  data(
    'mes-ventes-recentes',
    'Mes dernières ventes',
    'Dernières ventes de ma session',
    'CAISSE',
    'fa-solid fa-list',
    [6, 5],
    table(false, [limite(8, 30)]),
  ),
  data(
    'differes-a-relancer',
    'Différés clients',
    "Restant dû de l'officine, puis les ventes différées à relancer",
    'CAISSE',
    'fa-solid fa-calendar-xmark',
    [6, 5],
    table(false),
  ),

  // ── Stock ─────────────────────────────────────────────────────────────────
  data(
    'alertes-officine',
    "Alertes de l'officine",
    'Péremptions, ruptures, ajustements, prix, factures',
    'STOCK',
    'fa-solid fa-bell',
    [4, 4],
    {
      visualizations: ['TABLE', 'HBAR'],
      defaultViz: 'TABLE',
      usesPeriod: false,
    },
  ),
  data(
    'alertes-stock',
    'Alertes de stock',
    'Produits en rupture et sous le seuil critique',
    'STOCK',
    'fa-solid fa-triangle-exclamation',
    [4, 3],
    {
      visualizations: ['HBAR', 'BAR', 'TABLE'],
      defaultViz: 'HBAR',
      usesPeriod: false,
    },
  ),
  data(
    'peremptions',
    'Péremptions à venir',
    'Valeur qui périme dans les six mois, par tranche, et les périmés encore en stock',
    'STOCK',
    'fa-solid fa-clock',
    [6, 2],
    kpi(
      false,
      'BAISSE',
      "Valeur au prix d'achat HT des lots qui périment dans les 6 mois ; nombre de produits par tranche d'échéance ; périmés encore en stock.",
    ),
  ),
  data(
    'rotation-stock',
    'Rotation du stock',
    'Rotation moyenne, et produits à rotation rapide, normale, lente',
    'STOCK',
    'fa-solid fa-arrows-rotate',
    [6, 2],
    kpi(false, 'HAUSSE', 'Rotation annuelle = quantités vendues sur 12 mois ÷ stock. Rapide : plus de 4 fois par an ; lente : moins de 2.'),
  ),
  data('analyse-abc', 'Analyse ABC', 'Poids des classes A, B et C dans le CA', 'STOCK', 'fa-solid fa-arrow-down-wide-short', [6, 3], {
    visualizations: ['TABLE', 'BAR'],
    defaultViz: 'TABLE',
    usesPeriod: false,
    chartColumns: ['partCa'],
  }),

  data(
    'a-faire',
    "À faire aujourd'hui",
    'Commander, relancer, écouler : les actions prioritaires',
    'STOCK',
    'fa-solid fa-square-check',
    [6, 5],
    table(false, [limite(10, 50)]),
  ),
  data(
    'peremptions-valorisees',
    'Péremptions valorisées',
    'Valeur des lots qui périment dans les six mois',
    'STOCK',
    'fa-solid fa-hourglass',
    [3, 2],
    kpi(false, 'BAISSE', "Valeur au prix d'achat des lots dont la date de péremption est dans les 6 prochains mois."),
  ),
  data('stock-dormant', 'Stock dormant', 'Produits lents classés par valeur immobilisée', 'STOCK', 'fa-solid fa-circle-pause', [6, 5], {
    visualizations: ['TABLE', 'HBAR'],
    defaultViz: 'TABLE',
    usesPeriod: false,
    chartColumns: ['valeur'],
    params: [limite(10, 50)],
  }),
  data(
    'stock-valorise',
    'Stock valorisé',
    "Valeur d'achat du stock et marge potentielle",
    'STOCK',
    'fa-solid fa-box',
    [3, 2],
    kpi(false, 'NEUTRE', "Valeur du stock = quantité × prix d'achat moyen pondéré (PAMP) par article."),
  ),
  data(
    'sante-stock',
    'Santé du stock',
    'Valeur du stock, ce qui périme, ce qui dort, et sa rotation',
    'STOCK',
    'fa-solid fa-box',
    [3, 2],
    kpi(
      false,
      'NEUTRE',
      "Valeur du stock au prix d'achat HT ; parmi elle, ce qui périme dans les 6 mois et ce qui dort (produits lents) ; rotation annuelle moyenne ; marge potentielle à la revente.",
    ),
  ),

  // ── Achats ────────────────────────────────────────────────────────────────
  data(
    'achats-par-fournisseur',
    'Fournisseurs',
    'Achats de la période, délai, conformité et note de chaque fournisseur',
    'ACHATS',
    'fa-solid fa-truck',
    [6, 5],
    {
      visualizations: ['TABLE', 'HBAR'],
      defaultViz: 'TABLE',
      usesPeriod: true,
      chartColumns: ['montant'],
      params: [limite(10, 50)],
    },
  ),
  data(
    'qualite-fournisseurs',
    'Qualité fournisseurs',
    'Conformité et délai moyen sur 12 mois',
    'ACHATS',
    'fa-solid fa-certificate',
    [3, 2],
    kpi(false, 'HAUSSE', 'Taux de conformité = lignes reçues conformes ÷ lignes commandées, sur 12 mois glissants.'),
  ),
  data(
    'achats-periode',
    'Achats de la période',
    'Montant des réceptions fournisseurs',
    'ACHATS',
    'fa-solid fa-truck',
    [3, 2],
    kpi(true, 'NEUTRE', 'Montant total des réceptions fournisseurs validées (bons de livraison confirmés) sur la période.'),
  ),
  data(
    'commandes-en-cours',
    'Commandes en cours',
    'Commandes en attente et à réceptionner',
    'ACHATS',
    'fa-solid fa-inbox',
    [3, 2],
    kpi(false, 'NEUTRE', 'Commandes passées et non encore réceptionnées en totalité (lignes en attente de livraison).'),
  ),
  data(
    'synthese-achats',
    'Synthèse achats',
    'Achats de la période, commandes en cours et qualité fournisseurs',
    'ACHATS',
    'fa-solid fa-truck',
    [3, 3],
    kpi(true, 'NEUTRE', 'Réceptions de la période, commandes non livrées et taux de conformité fournisseurs en une tuile.'),
  ),
  data(
    'suggestions-reappro',
    'Réapprovisionnement',
    'Ruptures et stock critique, puis les produits à commander',
    'ACHATS',
    'fa-solid fa-lightbulb',
    [6, 5],
    table(false),
  ),
  data(
    'performance-fournisseurs',
    'Performance fournisseurs',
    'Délai, conformité et note des fournisseurs',
    'ACHATS',
    'fa-solid fa-chart-bar',
    [6, 4],
    {
      visualizations: ['TABLE', 'HBAR'],
      defaultViz: 'TABLE',
      usesPeriod: false,
      chartColumns: ['conformite'],
      params: [limite(5, 20)],
    },
  ),
  data('livraisons-du-jour', 'Livraisons du jour', "Commandes attendues aujourd'hui", 'ACHATS', 'fa-solid fa-box', [4, 3], table(false)),

  // ── Finances ──────────────────────────────────────────────────────────────
  data(
    'marge-12-mois',
    'Marge sur 12 mois',
    'Marge brute et taux moyen, 12 mois glissants',
    'FINANCES',
    'fa-solid fa-chart-line',
    [3, 2],
    kpi(false, 'HAUSSE', 'Marge brute cumulée sur les 12 derniers mois glissants, avec taux moyen sur la période.'),
  ),
  data('creances-tp', 'Créances par ancienneté', 'Encours des organismes par ancienneté', 'FINANCES', 'fa-solid fa-credit-card', [4, 4], {
    visualizations: ['BAR', 'HBAR', 'TABLE'],
    defaultViz: 'BAR',
    usesPeriod: false,
  }),
  data(
    'creances-par-organisme',
    'Créances tiers payant',
    "Ancienneté de l'encours, puis le détail par organisme",
    'FINANCES',
    'fa-solid fa-building',
    [6, 5],
    {
      visualizations: ['TABLE', 'HBAR'],
      defaultViz: 'TABLE',
      usesPeriod: false,
      chartColumns: ['encours'],
    },
  ),
  data(
    'differes-encours',
    'Restant dû des différés',
    'Montant restant dû sur les ventes différées',
    'FINANCES',
    'fa-solid fa-users',
    [3, 2],
    kpi(false, 'BAISSE', 'Montant restant dû sur toutes les ventes à crédit (différés) non encore soldées.'),
  ),
  data(
    'bilan-finances',
    'Bilan financier',
    'Reste à encaisser (tiers payant et différés), marge sur 12 mois',
    'FINANCES',
    'fa-solid fa-wallet',
    [6, 2],
    kpi(
      false,
      'BAISSE',
      'Reste à encaisser = encours des créances tiers payant + différés clients non soldés. Marge brute et taux sur les 12 derniers mois glissants.',
    ),
  ),

  // ── Mise en page ──────────────────────────────────────────────────────────
  {
    key: 'note',
    label: 'Note',
    description: 'Texte libre : consigne, rappel, commentaire',
    category: 'MISE_EN_PAGE',
    icon: 'fa-solid fa-align-left',
    defaultSize: { w: 4, h: 4 },
    loadComponent: () => import('./note/note-widget.component').then(m => m.NoteWidgetComponent),
  },
  {
    key: 'titre-section',
    label: 'Titre de section',
    description: 'Intertitre pour regrouper les tuiles',
    category: 'MISE_EN_PAGE',
    icon: 'fa-solid fa-minus',
    defaultSize: { w: 12, h: 2 },
    frameless: true,
    loadComponent: () => import('./section-title/section-title-widget.component').then(m => m.SectionTitleWidgetComponent),
  },
  {
    key: 'bandeau-alertes',
    label: "Bandeau d'alertes",
    description: 'Compteurs des alertes critiques et à traiter, cliquables vers leur écran',
    category: 'MISE_EN_PAGE',
    icon: 'fa-solid fa-bell',
    // Une ligne de 40 px : les cartes tiennent sur une ligne de texte
    defaultSize: { w: 12, h: 1 },
    frameless: true,
    loadComponent: () => import('./bandeau-alertes/bandeau-alertes-widget.component').then(m => m.BandeauAlertesWidgetComponent),
  },
];

/**
 * Lien « Détail » de chaque tuile : l'écran qui explique son chiffre. Les tuiles du caissier (sa caisse, ses ventes) et
 * les titres de section n'en ont pas.
 */
const DETAILS: Readonly<Record<string, CibleDetail>> = {
  'ca-net': 'pilotage-tableau-de-bord',
  'ca-vs-n1': 'pilotage-tableau-de-bord',
  'ca-evolution': 'pilotage-tableau-de-bord',
  'synthese-activite': 'pilotage-tableau-de-bord',
  'marge-brute': 'pilotage-rentabilite',
  'marge-12-mois': 'pilotage-rentabilite',
  'panier-moyen': 'pilotage-clients-equipe',
  'ventes-annulees': 'rapport-ventes',
  'ventes-par-type': 'rapport-ventes',
  'modes-reglement': 'pilotage-tresorerie',
  'top-produits': 'pilotage-analyser-produits',
  'pareto-produits': 'pilotage-analyser-produits',
  'ventes-par-tiers-payant': 'facturation-edition',
  'caisses-du-jour': 'gestion-caisses',
  'differes-a-relancer': 'differes',
  'differes-encours': 'differes',
  'alertes-stock': 'rapport-stock-alertes',
  peremptions: 'gestion-peremption',
  'peremptions-valorisees': 'gestion-peremption',
  'rotation-stock': 'pilotage-achats-stock',
  'stock-dormant': 'pilotage-achats-stock',
  'sante-stock': 'pilotage-achats-stock',
  'achats-par-fournisseur': 'pilotage-achats-stock',
  'achats-periode': 'pilotage-achats-stock',
  'synthese-achats': 'pilotage-achats-stock',
  'analyse-abc': 'rapport-stock-abc',
  'stock-valorise': 'rapport-stock-valorisation',
  'qualite-fournisseurs': 'rapport-fournisseurs',
  'performance-fournisseurs': 'rapport-fournisseurs',
  'creances-tp': 'facturation-factures',
  'creances-par-organisme': 'facturation-factures',
};

/** Photographies qui bougent lentement : le rafraîchissement automatique ne les recharge qu'au quart d'heure. */
const RAFRAICHISSEMENT_LENT = new Set([
  'stock-valorise',
  'stock-dormant',
  'sante-stock',
  'rotation-stock',
  'analyse-abc',
  'peremptions',
  'peremptions-valorisees',
  'alertes-stock',
  'suggestions-reappro',
  'creances-tp',
  'creances-par-organisme',
  'differes-encours',
  'marge-12-mois',
  'performance-fournisseurs',
  'qualite-fournisseurs',
  'bilan-finances',
]);

/** Tuiles d'alerte : une liste vide y est une bonne nouvelle, pas un manque de données. */
const ALERTES = new Set([
  'a-faire',
  'alertes-stock',
  'peremptions',
  'peremptions-valorisees',
  'stock-dormant',
  'suggestions-reappro',
  'differes-a-relancer',
]);

/** Base des indicateurs en montant (voir `DataWidgetSpec.base`). */
const BASES: Record<string, 'HT' | 'TTC'> = {
  'ca-net': 'TTC',
  'ca-vs-n1': 'TTC',
  'marge-brute': 'TTC',
  // Marge sur `sales_amount` (TTC, avant remise) moins le coût d'achat, comme `marge-brute`.
  'marge-12-mois': 'TTC',
  'panier-moyen': 'HT',
  'ventes-annulees': 'TTC',
  'synthese-activite': 'TTC',
  // Au prix d'achat HT du lot (`lot.prixachat`), comme le bandeau : ce que l'officine perd si le lot périme.
  'peremptions-valorisees': 'HT',
  peremptions: 'HT',
  // Au prix d'achat fournisseur, HT (la TVA déductible le traite ainsi, `TaxeServiceImpl`).
  'stock-valorise': 'HT',
  'sante-stock': 'HT',
  // Somme de `commande.ht_amount` (`CustomCommandeRepositoryImpl.getAchatPeriode`) : le montant HT saisi à la réception.
  'achats-periode': 'HT',
  // `commande.gross_amount` : coût des lignes à la commande, montant HT du bon une fois reçue.
  'commandes-en-cours': 'HT',
  'synthese-achats': 'HT',
};

/**
 * Widgets dont tout le contenu est repris par un autre (regroupement des tuiles, V2.1.87) : le catalogue ne propose
 * plus que le remplaçant. Ceux qui n'en montrent qu'une partie (ca-net, rotation-stock, modes-reglement sur la
 * période…) restent proposés.
 */
const REMPLACES: Record<string, string> = {
  'alertes-stock': 'suggestions-reappro',
  'performance-fournisseurs': 'achats-par-fournisseur',
  'creances-tp': 'creances-par-organisme',
  'differes-encours': 'differes-a-relancer',
  'mes-encaissements': 'ma-caisse',
  'peremptions-valorisees': 'peremptions',
  'stock-valorise': 'sante-stock',
  'achats-periode': 'synthese-achats',
  'ca-vs-n1': 'synthese-activite',
  'marge-12-mois': 'bilan-finances',
  'commandes-en-cours': 'synthese-achats',
  'qualite-fournisseurs': 'synthese-achats',
};

export const WIDGET_DEFINITIONS: readonly WidgetDefinition[] = DEFINITIONS.map(definition => ({
  ...definition,
  ...(Object.hasOwn(REMPLACES, definition.key) ? { remplacePar: REMPLACES[definition.key] } : {}),
  ...(Object.hasOwn(DETAILS, definition.key) ? { detail: DETAILS[definition.key] } : {}),
  ...(definition.data
    ? {
        data: {
          ...definition.data,
          ...(RAFRAICHISSEMENT_LENT.has(definition.key) ? { rafraichissementLent: true } : {}),
          ...(ALERTES.has(definition.key) ? { alerte: true } : {}),
          ...(Object.hasOwn(BASES, definition.key) ? { base: BASES[definition.key] } : {}),
        },
      }
    : {}),
}));

export function findWidgetDefinition(key: string): WidgetDefinition | undefined {
  return WIDGET_DEFINITIONS.find(d => d.key === key);
}
