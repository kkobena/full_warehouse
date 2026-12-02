import { formatDate } from 'app/shared/utils/format-utils';
import { ComparaisonMode, DashboardContextSettings, DateRange, PeriodPreset } from './dashboard.model';

export const DEFAULT_CONTEXT: DashboardContextSettings = { period: 'TODAY', refreshSeconds: 0, comparaison: 'AUTO' };

export const COMPARAISON_OPTIONS: { value: ComparaisonMode; label: string }[] = [
  { value: 'AUTO', label: 'Période comparable' },
  { value: 'PRECEDENTE', label: 'Période précédente' },
  { value: 'N1', label: 'Même période N-1' },
];

export const PERIOD_OPTIONS: { value: PeriodPreset; label: string }[] = [
  { value: 'TODAY', label: "Aujourd'hui" },
  { value: 'YESTERDAY', label: 'Hier' },
  { value: 'THIS_WEEK', label: 'Cette semaine' },
  { value: 'LAST_7_DAYS', label: '7 derniers jours' },
  { value: 'LAST_30_DAYS', label: '30 derniers jours' },
  { value: 'THIS_MONTH', label: 'Ce mois-ci' },
  { value: 'LAST_MONTH', label: 'Le mois dernier' },
  { value: 'THIS_QUARTER', label: 'Ce trimestre' },
  { value: 'THIS_YEAR', label: 'Cette année' },
];

export const REFRESH_OPTIONS: { value: number; label: string }[] = [
  { value: 0, label: 'Pas de rafraîchissement' },
  { value: 60, label: 'Toutes les minutes' },
  { value: 300, label: 'Toutes les 5 minutes' },
  { value: 900, label: 'Toutes les 15 minutes' },
];

/**
 * Règle de période de l'application côté écran — la même que `PeriodeCalendaire` côté serveur : périodes calendaires
 * « à date » (la semaine part du lundi, le mois du 1er, l'année du 1er janvier) et périodes glissantes de N jours
 * exactement (7 derniers jours = J−6 → J). Tableau de bord, accueil et rapports s'en servent.
 */

/** Bornes d'une période relative, calculées en date locale (celle de l'officine). */
export function resolvePeriod(preset: PeriodPreset, today: Date = new Date()): DateRange {
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const shift = (days: number): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
  switch (preset) {
    case 'YESTERDAY':
      return range(shift(-1), shift(-1));
    case 'THIS_WEEK':
      // du lundi à aujourd'hui (getDay : 0 = dimanche)
      return range(shift(-((d.getDay() + 6) % 7)), d);
    case 'LAST_7_DAYS':
      return derniersJours(7, d);
    case 'LAST_30_DAYS':
      return derniersJours(30, d);
    case 'THIS_MONTH':
      return range(new Date(d.getFullYear(), d.getMonth(), 1), d);
    case 'LAST_MONTH':
      return range(new Date(d.getFullYear(), d.getMonth() - 1, 1), new Date(d.getFullYear(), d.getMonth(), 0));
    case 'THIS_QUARTER':
      return range(new Date(d.getFullYear(), d.getMonth() - (d.getMonth() % 3), 1), d);
    case 'THIS_YEAR':
      return range(new Date(d.getFullYear(), 0, 1), d);
    case 'TODAY':
    default:
      return range(d, d);
  }
}

/** Les `n` derniers jours, aujourd'hui compris : exactement `n` jours (7 derniers jours = J−6 → J). */
export function derniersJours(n: number, today: Date = new Date()): DateRange {
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return range(new Date(d.getFullYear(), d.getMonth(), d.getDate() - (n - 1)), d);
}

export function parseContextSettings(raw: unknown): DashboardContextSettings {
  const value = raw as Partial<DashboardContextSettings> | null | undefined;
  const period = PERIOD_OPTIONS.some(o => o.value === value?.period) ? value!.period! : DEFAULT_CONTEXT.period;
  const refreshSeconds = REFRESH_OPTIONS.some(o => o.value === value?.refreshSeconds)
    ? value!.refreshSeconds!
    : DEFAULT_CONTEXT.refreshSeconds;
  const comparaison = COMPARAISON_OPTIONS.some(o => o.value === value?.comparaison) ? value!.comparaison! : 'AUTO';
  return { period, refreshSeconds, comparaison };
}

function range(start: Date, end: Date): DateRange {
  return { start: formatDate(start), end: formatDate(end) };
}

/** Bornes au format des paramètres des services (`fromDate` / `toDate`, `YYYY-MM-DD`). */
export interface BornesPeriode {
  fromDate: string;
  toDate: string;
}

/** Période de comparaison : bornes, heure limite du dernier jour (journée en cours), libellé daté. */
export interface ReferencePeriode extends BornesPeriode {
  heureMax?: string;
  /** « mar. 24 nov. à 10 h 05 », « 1 nov. – 30 nov. ». */
  designation: string;
  /** Une seule journée : « aucune vente le … » plutôt que « du … ». */
  unJour: boolean;
}

export function formaterBornes(preset: PeriodPreset, maintenant: Date = new Date()): BornesPeriode {
  const { start, end } = resolvePeriod(preset, maintenant);
  return { fromDate: start, toDate: end };
}

/**
 * Période à laquelle se comparer — mêmes règles que `PeriodeCalendaire.reference` côté serveur. Automatique : un jour se
 * compare au même jour de la semaine précédente (la veille d'un mardi est un lundi fermé) ; une semaine, un mois, un
 * trimestre, une année à date, à la même portion de la précédente ; sinon la même durée juste avant. Si la période finit
 * aujourd'hui, la référence s'arrête à la même heure de son dernier jour.
 */
export function calculerReference(
  preset: PeriodPreset,
  maintenant: Date = new Date(),
  comparaison: ComparaisonMode = 'AUTO',
): ReferencePeriode {
  const { start, end } = resolvePeriod(preset, maintenant);
  const debut = versDate(start);
  const fin = versDate(end);
  const [refDebut, refFin] = bornesReference(debut, fin, comparaison);
  const enCours = memeJour(fin, maintenant);
  const unJour = memeJour(refDebut, refFin);
  let designation = unJour
    ? `${JOURS[refDebut.getDay()]} ${formaterJourMois(refDebut)}`
    : `${formaterJourMois(refDebut)} – ${formaterJourMois(refFin)}`;
  if (refFin.getFullYear() !== fin.getFullYear()) {
    designation += ` ${refFin.getFullYear()}`;
  }
  const minutes = String(maintenant.getMinutes()).padStart(2, '0');
  if (enCours) {
    designation += ` à ${maintenant.getHours()} h ${minutes}`;
  }
  return {
    fromDate: formatDate(refDebut),
    toDate: formatDate(refFin),
    heureMax: enCours ? `${String(maintenant.getHours()).padStart(2, '0')}:${minutes}` : undefined,
    designation,
    unJour,
  };
}

function bornesReference(debut: Date, fin: Date, comparaison: ComparaisonMode): [Date, Date] {
  const jours = ecartJours(debut, fin) + 1;
  const precedente = (): [Date, Date] => [decaler(debut, -jours), decaler(debut, -1)];
  if (comparaison === 'PRECEDENTE') {
    return precedente();
  }
  if (comparaison === 'N1') {
    return [moinsMois(debut, 12), moinsMois(fin, 12)];
  }
  if (jours === 1) {
    return [decaler(debut, -7), decaler(fin, -7)];
  }
  const memeMois = debut.getFullYear() === fin.getFullYear() && debut.getMonth() === fin.getMonth();
  if (debut.getDate() === 1 && memeMois) {
    const refDebut = new Date(debut.getFullYear(), debut.getMonth() - 1, 1);
    // Le 31 mars se compare au 28 février, pas au 3 mars ; un mois complet au mois précédent complet
    const refFin = estFinDeMois(fin)
      ? finDeMois(refDebut)
      : new Date(refDebut.getFullYear(), refDebut.getMonth(), Math.min(fin.getDate(), finDeMois(refDebut).getDate()));
    return [refDebut, refFin];
  }
  if (debut.getMonth() === 0 && debut.getDate() === 1 && debut.getFullYear() === fin.getFullYear()) {
    return [moinsMois(debut, 12), moinsMois(fin, 12)];
  }
  if (debut.getDate() === 1 && debut.getMonth() % 3 === 0 && fin < new Date(debut.getFullYear(), debut.getMonth() + 3, 1)) {
    return [moinsMois(debut, 3), estFinDeMois(fin) ? finDeMois(moinsMois(fin, 3)) : moinsMois(fin, 3)];
  }
  if (debut.getDay() === 1 && jours <= 7) {
    return [decaler(debut, -7), decaler(fin, -7)];
  }
  return precedente();
}

const JOURS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

function formaterJourMois(date: Date): string {
  return `${date.getDate()} ${MOIS[date.getMonth()]}`;
}

function versDate(iso: string): Date {
  const [annee, mois, jour] = iso.split('-').map(Number);
  return new Date(annee, mois - 1, jour);
}

function decaler(date: Date, jours: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + jours);
}

/** Recule de `n` mois en bornant le jour à la longueur du mois d'arrivée (29 février → 28 février). */
function moinsMois(date: Date, n: number): Date {
  const premier = new Date(date.getFullYear(), date.getMonth() - n, 1);
  return new Date(premier.getFullYear(), premier.getMonth(), Math.min(date.getDate(), finDeMois(premier).getDate()));
}

function finDeMois(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0);
}

function estFinDeMois(date: Date): boolean {
  return date.getDate() === finDeMois(date).getDate();
}

function ecartJours(debut: Date, fin: Date): number {
  return Math.round(
    (Date.UTC(fin.getFullYear(), fin.getMonth(), fin.getDate()) - Date.UTC(debut.getFullYear(), debut.getMonth(), debut.getDate())) /
      86_400_000,
  );
}

function memeJour(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}
