import { Injectable } from '@angular/core';
import { Observable, Subject } from 'rxjs';

/**
 * F4 au comptant : ouvrir la recherche client du panneau client de l'en-tête. Le raccourci est géré par le
 * formulaire de vente, le panneau appartient à l'écran parent (`sales-home`) — ce service les relie.
 * Sans panneau affiché (pas de vente en cours), la demande reste sans effet.
 */
@Injectable({ providedIn: 'root' })
export class RechercheClientComptoirService {
  private readonly demandes = new Subject<void>();

  /** Demandes d'ouverture, lues par le panneau client. */
  readonly demandes$: Observable<void> = this.demandes.asObservable();

  ouvrir(): void {
    this.demandes.next();
  }
}
