import { inject } from '@angular/core';
import { ActivatedRoute, ParamMap } from '@angular/router';
import { NgbDateStruct } from '@ng-bootstrap/ng-bootstrap';

/** Période transmise par un lien « Détail » de l'accueil ou d'une tuile (`?du=&au=`, `construireLienDetail`). */
export interface PeriodeDemandee {
  du: Date;
  au: Date;
}

/**
 * `?du=YYYY-MM-DD&au=YYYY-MM-DD`, si les deux dates sont valides et dans l'ordre ; sinon null, et le
 * rapport garde sa période par défaut.
 */
export function lirePeriodeDemandee(params: ParamMap): PeriodeDemandee | null {
  const du = lireDateIso(params.get('du'));
  const au = lireDateIso(params.get('au'));
  return du && au && du <= au ? { du, au } : null;
}

/**
 * La période demandée par l'URL de la route courante. À appeler en contexte d'injection (initialiseur de
 * champ) ; sans route — composant monté hors routeur, test — elle vaut null.
 */
export function injecterPeriodeDemandee(): PeriodeDemandee | null {
  const route = inject(ActivatedRoute, { optional: true });
  return route ? lirePeriodeDemandee(route.snapshot.queryParamMap) : null;
}

/** Vrai si la période tient dans un seul mois civil : un rapport mensuel peut alors l'afficher sans la trahir. */
export function dansUnSeulMois(periode: PeriodeDemandee): boolean {
  return periode.du.getFullYear() === periode.au.getFullYear() && periode.du.getMonth() === periode.au.getMonth();
}

/** Vrai si la période tient dans une seule année civile. */
export function dansUneSeuleAnnee(periode: PeriodeDemandee): boolean {
  return periode.du.getFullYear() === periode.au.getFullYear();
}

export function versNgbDate(date: Date): NgbDateStruct {
  return { year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate() };
}

/**
 * Date `YYYY-MM-DD` lue champ par champ, en heure locale : `new Date('…')` la prendrait en UTC et pourrait
 * reculer d'un jour. Une date impossible (31 février) est refusée plutôt que reportée au mois suivant.
 */
function lireDateIso(valeur: string | null): Date | null {
  const correspondance = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valeur ?? '');
  if (!correspondance) {
    return null;
  }
  const [annee, mois, jour] = [+correspondance[1], +correspondance[2], +correspondance[3]];
  const date = new Date(annee, mois - 1, jour);
  return date.getFullYear() === annee && date.getMonth() === mois - 1 && date.getDate() === jour ? date : null;
}
