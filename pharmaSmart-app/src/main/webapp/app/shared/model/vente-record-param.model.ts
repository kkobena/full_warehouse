import { OrderBy, StatGroupBy, TypeVente } from './enumerations/type-vente.model';
import { TypeCa } from './enumerations/type-ca.model';
import { CaPeriodeFilter } from './enumerations/ca-periode-filter.model';

export class VenteRecordParam {
  fromDate?: string;
  toDate?: string;
  /** Heure limite (HH:mm) du dernier jour : compare une journée en cours à la même heure d'un autre jour. */
  heureMax?: string;
  typeVente?: TypeVente;
  canceled?: boolean;
  differeOnly?: boolean;
  categorieChiffreAffaire?: TypeCa;
  dashboardPeriode?: CaPeriodeFilter;
  venteStatGroupBy?: StatGroupBy;
  start?: number;
  limit?: number;
  size?: number;
  search?: string;
  produitId?: number;
  order?: OrderBy;
}
