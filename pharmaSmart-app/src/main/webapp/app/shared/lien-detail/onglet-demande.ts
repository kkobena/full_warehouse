import { Signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

/**
 * L'onglet demandé par `?onglet=` (lien « Détail » de l'accueil), s'il existe et que l'utilisateur peut le voir ;
 * sinon null, et la page garde son onglet par défaut.
 */
export function lireOngletDemande(route: ActivatedRoute, onglets: Readonly<Record<string, Signal<boolean>>>): string | null {
  const demande = route.snapshot.queryParamMap.get('onglet');
  return demande && Object.hasOwn(onglets, demande) && onglets[demande]() ? demande : null;
}
