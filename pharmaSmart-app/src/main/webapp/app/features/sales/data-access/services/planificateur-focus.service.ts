import { afterNextRender, ErrorHandler, inject, Injectable, Injector } from '@angular/core';

/**
 * Donne le focus au bon moment, dans l'ordre des demandes (lot 10).
 *
 * Le comptoir donnait le focus par `setTimeout(…, 100)`, `150`, `200`… Ces délais ne servaient pas
 * qu'à attendre le rendu : ils décidaient, sans le dire, QUI gagnait quand deux demandes se
 * croisaient — la plus longue. Ici l'ordre est explicite : la dernière demande donne le focus final.
 *
 * Une demande s'exécute :
 * 1. après le prochain rendu — le champ visé existe, ses entrées sont à jour ;
 * 2. puis dans une tâche suivante (`setTimeout(0)`) — APRÈS la restitution du focus par ng-bootstrap,
 *    qui rend le focus à l'élément d'avant la modale par un `setTimeout(0)` lancé à la fermeture, donc
 *    avant le callback qui nous appelle. Sans cette tâche, une modale refermée reprendrait le focus.
 *
 * Les demandes d'un même cycle s'exécutent toutes, dans l'ordre (file, pas « dernière gagnante ») :
 * une demande peut porter un effet — remettre la quantité à 1, puis rétablir celle tapée — qui ne
 * doit pas disparaître. Une demande faite PENDANT l'exécution part au cycle suivant : c'est ainsi
 * qu'un `select()` attend que la valeur posée par l'action précédente soit rendue dans le champ.
 */
@Injectable({ providedIn: 'root' })
export class PlanificateurFocus {
  private readonly injecteur = inject(Injector);
  private readonly gestionnaireErreurs = inject(ErrorHandler);
  private file: (() => void)[] = [];
  private cyclePrevu = false;

  planifier(action: () => void): void {
    this.file.push(action);
    if (this.cyclePrevu) {
      return;
    }
    this.cyclePrevu = true;
    afterNextRender(() => setTimeout(() => this.executerCycle(), 0), { injector: this.injecteur });
  }

  private executerCycle(): void {
    const actions = this.file;
    this.file = [];
    this.cyclePrevu = false;
    // Une demande en échec (composant détruit entre-temps…) n'empêche pas les suivantes.
    for (const action of actions) {
      try {
        action();
      } catch (erreur: unknown) {
        this.gestionnaireErreurs.handleError(erreur);
      }
    }
  }
}
