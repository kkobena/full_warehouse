import { computed, effect, Injectable, signal } from '@angular/core';
import { ComparaisonMode, DashboardContextSettings, PeriodPreset } from '../models/dashboard.model';
import { DEFAULT_CONTEXT, resolvePeriod } from '../models/period';

/**
 * Période et rafraîchissement communs aux tuiles d'un dashboard, façon sélecteur de temps de
 * Kibana. Fourni par l'écran (éditeur ou accueil) : les widgets, créés dans son arbre, l'injectent.
 */
@Injectable()
export class DashboardContext {
  readonly period = signal<PeriodPreset>(DEFAULT_CONTEXT.period);
  readonly refreshSeconds = signal(DEFAULT_CONTEXT.refreshSeconds);
  readonly comparaison = signal<ComparaisonMode>('AUTO');
  /** Incrémenté à chaque rafraîchissement, manuel ou automatique : les widgets rechargent. */
  readonly tick = signal(0);
  /** Incrémenté par « Actualiser » seulement : même les tuiles à rafraîchissement lent rechargent. */
  readonly tickManuel = signal(0);
  /** Dernier chargement réussi d'une tuile : la fraîcheur affichée dans la barre de contexte. */
  readonly derniereMiseAJour = signal<Date | null>(null);

  readonly range = computed(() => resolvePeriod(this.period()));
  readonly settings = computed<DashboardContextSettings>(() => ({
    period: this.period(),
    refreshSeconds: this.refreshSeconds(),
    comparaison: this.comparaison(),
  }));

  constructor() {
    effect(onCleanup => {
      const seconds = this.refreshSeconds();
      if (seconds <= 0) {
        return;
      }
      const timer = setInterval(() => this.rafraichirAutomatiquement(), seconds * 1000);
      onCleanup(() => clearInterval(timer));
    });
  }

  apply(settings: DashboardContextSettings): void {
    this.period.set(settings.period);
    this.refreshSeconds.set(settings.refreshSeconds);
    this.comparaison.set(settings.comparaison ?? 'AUTO');
  }

  /** Une tuile vient de recevoir ses données. */
  noterChargement(): void {
    this.derniereMiseAJour.set(new Date());
  }

  /** « Actualiser » : toutes les tuiles rechargent. */
  refresh(): void {
    this.tickManuel.update(t => t + 1);
    this.tick.update(t => t + 1);
  }

  /** Rafraîchissement périodique : les tuiles à rafraîchissement lent attendent leur tour. */
  rafraichirAutomatiquement(): void {
    this.tick.update(t => t + 1);
  }
}
