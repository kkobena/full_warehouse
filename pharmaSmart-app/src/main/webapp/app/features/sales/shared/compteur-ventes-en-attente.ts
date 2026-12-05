import { DOCUMENT, effect, inject, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter, fromEvent } from 'rxjs';

/**
 * Rafraîchit le compteur des ventes en attente sans minuterie (plan d'amélioration des ventes, 2.4).
 *
 * Le compteur porte sur les ventes ouvertes du caissier, celle en cours comprise : il ne bouge que
 * lorsque la vente courante change — création au premier article, mise en attente, finalisation,
 * abandon, reprise. On recharge donc quand `venteCourante()` change, et au retour sur l'onglet (un
 * autre poste a pu mettre une vente en attente, la purge nocturne a pu passer). Rien tant que
 * `actif()` est faux. Le premier passage fait le chargement initial.
 *
 * À appeler dans un contexte d'injection (constructeur ou initialiseur de champ) : l'écouteur est
 * retiré à la destruction.
 */
export function suivreCompteurVentesEnAttente(venteCourante: () => unknown, actif: () => boolean, charger: () => void): void {
  const document = inject(DOCUMENT);
  effect(() => {
    venteCourante();
    if (actif()) {
      untracked(charger);
    }
  });
  fromEvent(document, 'visibilitychange')
    .pipe(
      filter(() => document.visibilityState === 'visible' && untracked(actif)),
      takeUntilDestroyed(),
    )
    .subscribe(() => charger());
}
