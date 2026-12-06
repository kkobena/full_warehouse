import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { NgbDropdown, NgbDropdownItem, NgbDropdownMenu, NgbDropdownToggle } from '@ng-bootstrap/ng-bootstrap';
import { catchError, of, switchMap } from 'rxjs';
import { DashboardResolverService } from 'app/core/auth/dashboard-resolver.service';
import { NotificationService } from 'app/shared/services/notification.service';
import { Accueil } from '../../models/dashboard.model';
import { DashboardLayoutApiService } from '../../data-access/services/dashboard-layout-api.service';
import { errorMessage } from '../../data-access/error-message';

/**
 * Choix de l'accueil : l'accueil classique ou un tableau de bord en tuiles, au goût de chacun. Absent quand il n'y a
 * qu'un accueil possible. Le choix est enregistré côté serveur et suit l'utilisateur d'un poste à l'autre.
 */
@Component({
  selector: 'app-choix-accueil',
  imports: [NgbDropdown, NgbDropdownToggle, NgbDropdownMenu, NgbDropdownItem],
  template: `
    @if (accueils().length > 1) {
      <div ngbDropdown container="body" placement="bottom-end">
        <button
          [disabled]="enCours()"
          aria-label="Changer d'accueil"
          class="btn btn-sm btn-outline-secondary choix-accueil-bouton"
          ngbDropdownToggle
          type="button"
        >
          <i aria-hidden="true" [class]="enCours() ? 'fa-solid fa-spin fa-spinner' : iconeDe(actif())"></i>
          <span class="d-none d-md-inline ms-1">{{ actif()?.libelle ?? 'Accueil' }}</span>
        </button>
        <div class="choix-accueil-menu" ngbDropdownMenu>
          <h6 class="dropdown-header">Mon accueil</h6>
          @for (accueil of accueils(); track accueil.layoutId) {
            <button (click)="choisir(accueil)" [attr.aria-current]="accueil.actif ? 'true' : null" ngbDropdownItem type="button">
              <span class="d-flex align-items-start gap-2">
                <i aria-hidden="true" [class]="iconeDe(accueil) + ' mt-1'"></i>
                <span class="flex-grow-1">
                  <span class="d-block" [class.fw-semibold]="accueil.actif">{{ accueil.libelle }}</span>
                  @if (accueil.description) {
                    <small class="d-block text-body-secondary text-wrap">{{ accueil.description }}</small>
                  }
                </span>
                @if (accueil.actif) {
                  <i aria-hidden="true" class="fa-solid fa-check text-success mt-1"></i>
                }
              </span>
            </button>
          }
        </div>
      </div>
    }
  `,
  styles: `
    .choix-accueil-bouton {
      white-space: nowrap;
    }
    .choix-accueil-menu {
      min-width: 18rem;
      max-width: 22rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChoixAccueilComponent {
  protected readonly accueils = signal<Accueil[]>([]);
  protected readonly enCours = signal(false);
  protected readonly actif = computed(() => this.accueils().find(accueil => accueil.actif) ?? null);

  private readonly api = inject(DashboardLayoutApiService);
  private readonly resolver = inject(DashboardResolverService);
  private readonly notification = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    this.api
      .listerAccueils()
      .pipe(
        catchError(() => of<Accueil[]>([])),
        takeUntilDestroyed(),
      )
      .subscribe(accueils => this.accueils.set(accueils));
  }

  protected iconeDe(accueil: Accueil | null): string {
    return accueil?.componentKey === 'CUSTOM' ? 'fa-solid fa-table-cells-large' : 'fa-solid fa-house';
  }

  /** Enregistre le choix puis recharge l'accueil résolu : la page d'accueil bascule d'elle-même. */
  protected choisir(accueil: Accueil): void {
    if (accueil.actif || this.enCours()) {
      return;
    }
    this.enCours.set(true);
    this.api
      .choisirAccueil(accueil.layoutId)
      .pipe(
        switchMap(() => this.resolver.reload()),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        complete: () => this.enCours.set(false),
        error: (err: HttpErrorResponse) => {
          this.enCours.set(false);
          this.notification.error(errorMessage(err, "L'accueil n'a pas pu être changé."));
        },
      });
  }
}
