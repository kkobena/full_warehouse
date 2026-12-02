import { ReceiptStatut } from './enumerations/receipt-statut';

export class AchatRecordParam {
  fromDate?: string;
  toDate?: string;
  receiptStatuts?: ReceiptStatut[];
  fournisseurId?: number;
}
