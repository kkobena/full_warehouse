import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AlertesOfficineService } from 'app/shared/alertes/alertes-officine.service';
import { DashboardItem, WidgetComponent } from '../../models/dashboard.model';

/**
 * Les pastilles d'alertes de l'accueil classique, en tête de grille : ce qui demande une action, cliquable vers l'écran
 * qui la traite. Même service que la cloche et l'accueil classique : les alertes sont filtrées par les droits de
 * l'utilisateur, et « Tout voir » ouvre le panneau d'alertes.
 */
@Component({
  selector: 'app-bandeau-alertes-widget',
  imports: [RouterLink],
  template: `
    <div class="bandeau-alertes" role="group" aria-label="Alertes à traiter">
      @for (alerte of alertes.alertesATraiter(); track alerte.code) {
        @if (alerte.lien && !editMode()) {
          <a
            [class]="'quick-alert-card quick-alert-' + (alerte.gravite === 'CRITIQUE' ? 'danger' : 'warn')"
            [queryParams]="alerte.lien.queryParams"
            [routerLink]="alerte.lien.route"
            [title]="alerte.detail"
          >
            <i aria-hidden="true" [class]="alerte.icone"></i>
            <span class="quick-alert-label">{{ alerte.libelle }}</span>
            <span class="quick-alert-badge">{{ alerte.nombre }}</span>
          </a>
        } @else {
          <span
            [class]="'quick-alert-card quick-alert-static quick-alert-' + (alerte.gravite === 'CRITIQUE' ? 'danger' : 'warn')"
            [title]="alerte.detail"
          >
            <i aria-hidden="true" [class]="alerte.icone"></i>
            <span class="quick-alert-label">{{ alerte.libelle }}</span>
            <span class="quick-alert-badge">{{ alerte.nombre }}</span>
          </span>
        }
      } @empty {
        @if (alertes.disponible() && alertes.charge()) {
          <span class="quick-alert-card quick-alert-static quick-alert-success">
            <i aria-hidden="true" class="pi pi-check-circle"></i>
            <span class="quick-alert-label">Rien d'urgent</span>
          </span>
        } @else if (!alertes.disponible()) {
          <span class="text-body-secondary small">Aucune alerte n'est ouverte à votre profil.</span>
        }
      }
      @if (alertes.disponible() && !editMode()) {
        <button (click)="alertes.ouvrirPanneau()" aria-haspopup="dialog" class="btn btn-link btn-sm" type="button">
          Tout voir<i aria-hidden="true" class="pi pi-angle-right ms-1"></i>
        </button>
      }
    </div>
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      height: 100%;
    }
    .bandeau-alertes {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
      width: 100%;
      overflow: hidden;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BandeauAlertesWidgetComponent implements WidgetComponent {
  readonly item = input.required<DashboardItem>();
  /** Dans l'éditeur, les pastilles ne naviguent pas : un clic sert à déplacer la tuile. */
  readonly editMode = input(false);
  readonly paramsChange = output<Record<string, string>>();

  protected readonly alertes = inject(AlertesOfficineService);
}
