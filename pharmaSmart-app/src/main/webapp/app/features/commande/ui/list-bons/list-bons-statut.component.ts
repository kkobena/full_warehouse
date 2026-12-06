import { Component, computed, input, ChangeDetectionStrategy } from '@angular/core';
import { BadgeComponent } from 'app/shared/ui';
import { IDelivery } from '../../../../shared/model/delevery.model';

type PrimeSeverity = 'success' | 'info' | 'warn' | 'danger' | 'secondary' | 'contrast';

@Component({
  selector: 'app-list-bons-statut',
  imports: [BadgeComponent],
  template: `<app-badge [label]="label()" [severity]="severity()" [icon]="icon()" [rounded]="true" />`,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [
    `
      :host {
        display: flex;
        align-items: center;
        height: 100%;
      }
    `,
  ],
})
export class ListBonsStatutComponent {
  delivery = input<IDelivery | null>(null);

  readonly label = computed(() => {
    const status = this.delivery()?.orderStatus ?? (this.delivery() as any)?.statut;
    return status === 'RECEIVED' ? 'En attente de saisie' : 'Clôturé';
  });

  readonly severity = computed<PrimeSeverity>(() => {
    const status = this.delivery()?.orderStatus ?? (this.delivery() as any)?.statut;
    return status === 'RECEIVED' ? 'warn' : 'success';
  });

  readonly icon = computed(() => {
    const status = this.delivery()?.orderStatus ?? (this.delivery() as any)?.statut;
    return status === 'RECEIVED' ? 'fa-solid fa-inbox' : 'fa-solid fa-circle-check';
  });
}
