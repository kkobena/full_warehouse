import { ChangeDetectionStrategy, Component, inject, output } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ButtonComponent, SelectComponent } from 'app/shared/ui';
import { ComparaisonMode, PeriodPreset } from '../../models/dashboard.model';
import { COMPARAISON_OPTIONS, PERIOD_OPTIONS, REFRESH_OPTIONS } from '../../models/period';
import { DashboardContext } from '../../data-access/dashboard-context';

/** Période et rafraîchissement du dashboard, appliqués à toutes ses tuiles. */
@Component({
  selector: 'app-dashboard-context-bar',
  imports: [FormsModule, SelectComponent, ButtonComponent, DatePipe],
  template: `
    <div class="d-flex flex-wrap align-items-center gap-2">
      <app-select
        class="context-select"
        [style]="{ 'min-width': '12rem' }"
        label="Période"
        ariaLabel="Période"
        [items]="periodOptions"
        bindLabel="label"
        bindValue="value"
        [searchable]="false"
        [ngModel]="context.period()"
        (ngModelChange)="setPeriod($event)"
      />
      <app-select
        class="context-select"
        [style]="{ 'min-width': '13rem' }"
        label="Comparer à"
        ariaLabel="Période de comparaison des indicateurs"
        [items]="comparaisonOptions"
        bindLabel="label"
        bindValue="value"
        [searchable]="false"
        [ngModel]="context.comparaison()"
        (ngModelChange)="setComparaison($event)"
      />
      <app-select
        class="context-select"
        [style]="{ 'min-width': '15rem' }"
        label="Rafraîchissement"
        ariaLabel="Rafraîchissement automatique"
        [items]="refreshOptions"
        bindLabel="label"
        bindValue="value"
        [searchable]="false"
        [ngModel]="context.refreshSeconds()"
        (ngModelChange)="setRefresh($event)"
      />
      <app-button
        icon="pi pi-refresh"
        [iconOnly]="true"
        size="small"
        severity="secondary"
        [outlined]="true"
        ariaLabel="Actualiser"
        (clicked)="context.refresh()"
      />
      @if (context.derniereMiseAJour(); as maj) {
        <span class="small text-body-secondary text-nowrap" aria-live="polite">
          <i class="pi pi-clock me-1" aria-hidden="true"></i>Mis à jour à {{ maj | date: 'HH:mm' }}
        </span>
      }
    </div>
  `,
  styleUrl: './dashboard-context-bar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardContextBarComponent {
  protected readonly context = inject(DashboardContext);
  /** La période ou le rafraîchissement a changé (l'éditeur le compte comme une modification). */
  readonly changed = output();

  protected readonly periodOptions = PERIOD_OPTIONS;
  protected readonly refreshOptions = REFRESH_OPTIONS;
  protected readonly comparaisonOptions = COMPARAISON_OPTIONS;

  protected setPeriod(period: PeriodPreset | null): void {
    if (period && period !== this.context.period()) {
      this.context.period.set(period);
      this.changed.emit();
    }
  }

  protected setRefresh(seconds: number | null): void {
    if (seconds != null && seconds !== this.context.refreshSeconds()) {
      this.context.refreshSeconds.set(seconds);
      this.changed.emit();
    }
  }

  protected setComparaison(comparaison: ComparaisonMode | null): void {
    if (comparaison && comparaison !== this.context.comparaison()) {
      this.context.comparaison.set(comparaison);
      this.changed.emit();
    }
  }
}
