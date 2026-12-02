import dayjs from 'dayjs';

/**
 * Périodes de l'accueil. Ce sont des périodes calendaires « à date », comme au pilotage : la semaine
 * part du lundi, le mois du 1er, l'année du 1er janvier. Les anciennes fenêtres glissantes
 * (`weekly` = 8 jours) chevauchaient d'un jour la fenêtre précédente.
 */
export type PeriodeAccueil = 'jour' | 'hier' | 'semaine' | 'mois' | 'annee';

export interface BornesPeriode {
  fromDate: string;
  toDate: string;
}

/** Période de comparaison : bornes, heure limite du dernier jour (journée en cours), libellé daté. */
export interface ReferencePeriode extends BornesPeriode {
  heureMax?: string;
  /** « mar. 24 nov. à 10 h 05 », « 1 – 30 nov. ». */
  designation: string;
  /** Une seule journée : « aucune vente le … » plutôt que « du … ». */
  unJour: boolean;
}

const FORMAT = 'YYYY-MM-DD';

/** Début et fin de la période, `maintenant` compris. */
export function calculerBornes(periode: PeriodeAccueil, maintenant: dayjs.Dayjs): { debut: dayjs.Dayjs; fin: dayjs.Dayjs } {
  const jour = maintenant.startOf('day');
  switch (periode) {
    case 'jour':
      return { debut: jour, fin: jour };
    case 'hier':
      return { debut: jour.subtract(1, 'day'), fin: jour.subtract(1, 'day') };
    case 'semaine':
      // Lundi de la semaine en cours (dayjs : dimanche = 0).
      return { debut: jour.subtract((jour.day() + 6) % 7, 'day'), fin: jour };
    case 'mois':
      return { debut: jour.startOf('month'), fin: jour };
    case 'annee':
      return { debut: jour.startOf('year'), fin: jour };
  }
}

export function formaterBornes(periode: PeriodeAccueil, maintenant: dayjs.Dayjs): BornesPeriode {
  const { debut, fin } = calculerBornes(periode, maintenant);
  return { fromDate: debut.format(FORMAT), toDate: fin.format(FORMAT) };
}

/**
 * Période à laquelle se comparer — mêmes règles que `WidgetPeriods.Period.reference` côté serveur :
 * un jour se compare au même jour de la semaine précédente (la veille d'un mardi est un lundi fermé) ;
 * une semaine, un mois, une année à date, à la même portion de la précédente. Si la période finit
 * aujourd'hui, la référence s'arrête à la même heure de son dernier jour.
 */
export function calculerReference(periode: PeriodeAccueil, maintenant: dayjs.Dayjs): ReferencePeriode {
  const { debut, fin } = calculerBornes(periode, maintenant);
  let refDebut: dayjs.Dayjs;
  let refFin: dayjs.Dayjs;
  switch (periode) {
    case 'jour':
    case 'hier':
    case 'semaine':
      refDebut = debut.subtract(1, 'week');
      refFin = fin.subtract(1, 'week');
      break;
    case 'mois': {
      refDebut = debut.subtract(1, 'month');
      // Le 31 mars se compare au 28 février, pas au 3 mars.
      refFin = refDebut.date(Math.min(fin.date(), refDebut.daysInMonth()));
      break;
    }
    case 'annee':
      refDebut = debut.subtract(1, 'year');
      refFin = fin.subtract(1, 'year');
      break;
  }
  const enCours = fin.isSame(maintenant, 'day');
  const heureMax = enCours ? maintenant.format('HH:mm') : undefined;
  const unJour = refDebut.isSame(refFin, 'day');
  let designation = unJour ? formaterJour(refDebut) : `${formaterDate(refDebut)} – ${formaterDate(refFin)}`;
  if (refFin.year() !== fin.year()) {
    designation += ` ${refFin.year()}`;
  }
  if (heureMax) {
    designation += ` à ${maintenant.hour()} h ${maintenant.format('mm')}`;
  }
  return { fromDate: refDebut.format(FORMAT), toDate: refFin.format(FORMAT), heureMax, designation, unJour };
}

const JOURS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

function formaterJour(date: dayjs.Dayjs): string {
  return `${JOURS[date.day()]} ${formaterDate(date)}`;
}

function formaterDate(date: dayjs.Dayjs): string {
  return `${date.date()} ${MOIS[date.month()]}`;
}
