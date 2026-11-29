import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';
import type { NgbDateStruct } from '@ng-bootstrap/ng-bootstrap';

/**
 * La date de livraison d'un bon va de sa date de création à aujourd'hui : un bon n'est pas livré avant d'avoir été
 * créé, ni dans le futur. Le serveur applique la même règle ; le formulaire la rend visible avant l'envoi.
 */
export interface BornesDateDeLivraison {
  min: NgbDateStruct | null;
  max: NgbDateStruct;
}

export function versNgbDate(date: Date): NgbDateStruct {
  return { year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate() };
}

/**
 * Une date « AAAA-MM-JJ » lue comme une date locale. `new Date('2026-02-01')` la lit en UTC, et donne la veille
 * à l'ouest de Greenwich.
 */
export function dateIsoVersNgbDate(iso: string | null | undefined): NgbDateStruct | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '');
  return m ? { year: +m[1], month: +m[2], day: +m[3] } : null;
}

export function bornesDateDeLivraison(
  commande: { orderDate?: string; createdAt?: string },
  aujourdhui = new Date(),
): BornesDateDeLivraison {
  return {
    min: dateIsoVersNgbDate(commande.orderDate) ?? dateIsoVersNgbDate(commande.createdAt),
    max: versNgbDate(aujourdhui),
  };
}

function comparer(a: NgbDateStruct, b: NgbDateStruct): number {
  return a.year - b.year || a.month - b.month || a.day - b.day;
}

/** Erreur `dateAvantCreation` ou `dateFuture` selon la borne franchie ; rien pour une date vide. */
export function erreurDateDeLivraison(date: NgbDateStruct | null | undefined, bornes: BornesDateDeLivraison): ValidationErrors | null {
  if (!date) {
    return null;
  }
  if (bornes.min && comparer(date, bornes.min) < 0) {
    return { dateAvantCreation: true };
  }
  if (comparer(date, bornes.max) > 0) {
    return { dateFuture: true };
  }
  return null;
}

export function validateurDateDeLivraison(bornes: () => BornesDateDeLivraison): ValidatorFn {
  return (control: AbstractControl<NgbDateStruct | null>): ValidationErrors | null => erreurDateDeLivraison(control.value, bornes());
}
