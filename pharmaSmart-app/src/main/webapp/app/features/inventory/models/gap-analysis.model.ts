export type CauseEcart = 'CASSE' | 'VOL' | 'ERREUR_RECEPTION' | 'ERREUR_SAISIE' | 'PEREMPTION' | 'INCONNU';

export interface IGapLine {
  lineId: number;
  produitLibelle: string;
  quantityInit: number;
  quantityOnHand: number;
  gap: number;
  valeurEcart: number;
  existingCause?: CauseEcart;
  existingComment?: string;
}

export interface IGapEntry {
  lineId: number;
  cause: CauseEcart;
  commentaire?: string;
}

export interface IGapSummary {
  cause: CauseEcart;
  causeLabel: string;
  nbProduits: number;
  quantiteTotale: number;
}

export const CAUSE_ECART_OPTIONS: { value: CauseEcart; label: string; icon: string }[] = [
  { value: 'CASSE', label: 'Casse / dommage', icon: 'fa-solid fa-circle-xmark' },
  { value: 'VOL', label: 'Vol', icon: 'fa-solid fa-triangle-exclamation' },
  { value: 'ERREUR_RECEPTION', label: 'Erreur de réception', icon: 'fa-solid fa-inbox' },
  { value: 'ERREUR_SAISIE', label: 'Erreur de saisie', icon: 'fa-solid fa-pencil' },
  { value: 'PEREMPTION', label: 'Péremption', icon: 'fa-solid fa-calendar-xmark' },
  { value: 'INCONNU', label: 'Cause inconnue', icon: 'fa-solid fa-circle-question' },
];
