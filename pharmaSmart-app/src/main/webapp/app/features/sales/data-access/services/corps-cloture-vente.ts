import { ISales, SaleId } from 'app/shared/model/sales.model';

/**
 * Ce que le serveur lit d'une vente à l'encaissement, à la mise en attente et à la finalisation
 * d'une prévente — et rien d'autre.
 *
 * Le serveur recharge la vente depuis la base avant ces opérations : ses lignes, son client et ses
 * montants y sont déjà. Envoyer la vente entière (lignes, client avec ses tiers payants et
 * l'historique de leurs taux, prix d'achat…) ne servait à rien et faisait plusieurs dizaines de Ko
 * pour une vente ordinaire. Le montant dû n'en fait plus partie : le serveur prend le sien.
 *
 * Inventaire côté serveur : `SaleServiceImpl.save` / `putCashSaleOnHold` / `savePrevente`,
 * `ThirdPartySaleServiceImpl.save` / `putThirdPartySaleOnHold` / `savePrevente`,
 * `SaleCommonService.finalizeSale`, `PaymentServiceImpl.buildPaymentFromFromPaymentDTO`.
 */
export interface ICorpsClotureVente {
  /** Sous-type du DTO côté serveur (`@JsonTypeInfo`) : VNO au comptant, VO en assurance et carnet. */
  type: TypeCorpsCloture;
  id?: number;
  saleId?: SaleId;
  version?: number | null;
  customerId?: number;
  differe?: boolean;
  commentaire?: string;
  payrollAmount?: number;
  montantRendu?: number;
  caisseNum?: string;
  caisseEndNum?: string;
  payments?: ICorpsReglement[];
  /** Assurance et carnet : le numéro de bon saisi pour chaque tiers payant. */
  tiersPayants?: ICorpsTiersPayant[];
}

export type TypeCorpsCloture = 'VNO' | 'VO';

export interface ICorpsReglement {
  paymentMode?: { code?: string };
  paidAmount?: number;
  netAmount?: number;
  montantVerse?: number;
}

export interface ICorpsTiersPayant {
  id?: number;
  numBon?: string;
}

export function construireCorpsCloture(vente: ISales, type: TypeCorpsCloture): ICorpsClotureVente {
  const corps: ICorpsClotureVente = {
    type,
    id: vente.id,
    saleId: vente.saleId,
    version: vente.version,
    customerId: vente.customerId,
    differe: vente.differe,
    commentaire: vente.commentaire,
    payrollAmount: vente.payrollAmount,
    montantRendu: vente.montantRendu,
    caisseNum: vente.caisseNum,
    caisseEndNum: vente.caisseEndNum,
    payments: vente.payments?.map(reglement => ({
      paymentMode: reglement.paymentMode ? { code: reglement.paymentMode.code } : undefined,
      paidAmount: reglement.paidAmount,
      netAmount: reglement.netAmount,
      montantVerse: reglement.montantVerse,
    })),
  };
  if (type === 'VO') {
    corps.tiersPayants = vente.tiersPayants?.map(tiersPayant => ({ id: tiersPayant.id, numBon: tiersPayant.numBon }));
  }
  return corps;
}
