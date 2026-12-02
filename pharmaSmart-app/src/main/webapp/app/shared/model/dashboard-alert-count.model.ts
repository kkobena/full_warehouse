export interface IDashboardAlertCount {
  peremptionCount: number;
  ruptureCount: number;
  entreeCount: number;
  ajustementCount: number;
  prixModifCount: number;
  /** Produits SEMOIS urgents (rupture + sous seuil) — à commander en priorité */
  urgentCount: number;
  /** Factures tiers-payant dont l'échéance de règlement est dépassée */
  facturationOverdueCount: number;
  /** Factures fournisseurs échues non réglées (comptes fournisseurs AP) */
  comptesFournisseursOverdueCount: number;
  /** Parmi peremptionCount : produits dont un lot en stock est déjà périmé */
  perimeCount: number;
  /** Lots périmés encore en stock, au prix d'achat du lot */
  valeurPerimes?: number;
  /** Produits périmés de classe A ou A+ */
  perimesClasseA?: number;
  /** Lots qui périment dans moins de 3 mois, au prix d'achat du lot */
  valeurPeremptionsProches?: number;
  /** Produits proches de la péremption de classe A ou A+ */
  peremptionsProchesClasseA?: number;
}

export class DashboardAlertCount implements IDashboardAlertCount {
  constructor(
    public peremptionCount = 0,
    public ruptureCount = 0,
    public entreeCount = 0,
    public ajustementCount = 0,
    public prixModifCount = 0,
    public urgentCount = 0,
    public facturationOverdueCount = 0,
    public comptesFournisseursOverdueCount = 0,
    public perimeCount = 0,
  ) {}
}
