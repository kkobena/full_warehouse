import { IProduit } from 'app/shared/model/produit.model';
import { IClientTiersPayant } from 'app/shared/model/client-tiers-payant.model';
import { ITiersPayant } from './tierspayant.model';

export interface ICustomer {
  id?: number;
  assureId?: number;
  firstName?: string;
  lastName?: string;
  phone?: string;
  email?: string;
  createdAt?: string;
  updatedAt?: string;
  produits?: IProduit[];
  encours?: number;
  fullName?: string;
  type?: string;
  code?: string;
  num?: string;
  /** Fin de validité de la carte d'assuré de l'organisme principal (ISO). */
  dateFinValidite?: string;
  categorie?: string;
  datNaiss?: string;
  numAyantDroit?: string;
  sexe?: string;
  plafondConso?: number;
  plafondJournalier?: number;
  plafondAbsolu?: boolean;
  priorite?: number;
  taux?: number;
  ayantDroits?: ICustomer[];
  tiersPayants?: IClientTiersPayant[];
  tiersPayantId?: number;
  tiersPayant?: ITiersPayant;
  typeTiersPayant?: string;
}

export class Customer implements ICustomer {
  constructor(
    public id?: number,
    public assureId?: number,
    public firstName?: string,
    public lastName?: string,
    public phone?: string,
    public email?: string,
    public createdAt?: string,
    public updatedAt?: string,
    public produits?: IProduit[],
    public encours?: number,
    public fullName?: string,
    public type?: string,
    public code?: string,
    public num?: string,
    public numAyantDroit?: string,
    public categorie?: string,
    public datNaiss?: string,
    public sexe?: string,
    public plafondConso?: number,
    public plafondJournalier?: number,
    public plafondAbsolu?: boolean,
    public priorite?: number,
    public taux?: number,
    public ayantDroits?: ICustomer[],
    public tiersPayants?: IClientTiersPayant[],
    public tiersPayantId?: number,
  ) {}
}
