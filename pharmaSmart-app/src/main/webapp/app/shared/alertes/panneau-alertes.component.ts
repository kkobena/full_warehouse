import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { OffcanvasComponent } from 'app/shared/ui';
import { AlertesOfficineService } from './alertes-officine.service';

/**
 * Centre d'alertes : panneau latéral ouvert par la cloche (barre de navigation ou latérale) ou
 * par le bandeau de l'accueil. Monté une seule fois, dans la mise en page principale.
 */
@Component({
  selector: 'app-panneau-alertes',
  imports: [OffcanvasComponent, RouterLink, DatePipe, NgTemplateOutlet],
  templateUrl: './panneau-alertes.component.html',
  styleUrl: './panneau-alertes.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PanneauAlertesComponent {
  protected readonly alertes = inject(AlertesOfficineService);
  protected readonly rienATraiter = computed(() => this.alertes.charge() && this.alertes.nombreATraiter() === 0);
  /** L'activité est repliée : elle se consulte, elle ne réclame rien. */
  protected readonly activiteDepliee = signal(false);

  protected basculerActivite(): void {
    this.activiteDepliee.update(depliee => !depliee);
  }
}
