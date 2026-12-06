import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { catchError, map, of, switchMap } from 'rxjs';
import { AbilityService } from 'app/core/auth/ability.service';
import { AccountService } from 'app/core/auth/account.service';
import { DashboardResolverService } from 'app/core/auth/dashboard-resolver.service';
import { NotificationService } from 'app/shared/services/notification.service';
import { NgbConfirmDialogService } from 'app/shared/dialog/ngb-confirm-dialog/ngb-confirm-dialog.directive';
import { IDashboardLayout } from 'app/shared/model/dashboard-layout.model';
import { ButtonComponent, SkeletonComponent, ToolbarComponent } from 'app/shared/ui';
import { AllowedWidget } from '../../models/dashboard.model';
import { parseLayoutConfig } from '../../models/layout-config';
import { DEFAULT_CONTEXT } from '../../models/period';
import { widgetAvailability } from '../../models/widget-availability';
import { DashboardContext } from '../../data-access/dashboard-context';
import { DashboardWidgetApiService } from '../../data-access/services/dashboard-widget-api.service';
import { DashboardGridComponent } from '../../ui/dashboard-grid/dashboard-grid.component';
import { DashboardContextBarComponent } from '../../ui/context-bar/dashboard-context-bar.component';
import { DashboardViewportDirective } from '../../ui/dashboard-viewport.directive';
import { ChoixAccueilComponent } from '../../ui/choix-accueil/choix-accueil.component';
import { ExportAccueilComponent } from '../../ui/export-accueil/export-accueil.component';
import { DashboardLayoutApiService } from '../../data-access/services/dashboard-layout-api.service';
import { errorMessage } from '../../data-access/error-message';

/**
 * Dashboard personnalisable en lecture seule : l'accueil de l'utilisateur quand il en a choisi un.
 * La période s'y change le temps de la consultation, sans modifier le dashboard enregistré.
 */
@Component({
  selector: 'app-dashboard-view',
  imports: [
    ToolbarComponent,
    SkeletonComponent,
    ButtonComponent,
    DashboardGridComponent,
    DashboardContextBarComponent,
    DashboardViewportDirective,
    ChoixAccueilComponent,
    ExportAccueilComponent,
  ],
  providers: [DashboardContext],
  template: `
    <div class="pharma-smart-content" appDashboardViewport>
      <app-toolbar icon="fa-solid fa-table-cells-large" [title]="layout().name ?? 'Tableau de bord'" [compact]="true">
        <ng-container ngProjectAs="[toolbarFilters]">
          <app-dashboard-context-bar />
        </ng-container>
        <ng-container ngProjectAs="[toolbarActions]">
          <app-choix-accueil />
          @if (canEdit() && layout().modeleId) {
            <app-button
              label="Revenir au modèle"
              icon="fa-solid fa-rotate-left"
              size="small"
              severity="secondary"
              [text]="true"
              [loading]="retourEnCours()"
              title="Remettre ce tableau de bord dans l'état du modèle de l'officine (vos retouches seront perdues)"
              (clicked)="revenirAuModele()"
            />
          }
          @if (layout().id && allowed() !== null) {
            <app-export-accueil [accueilId]="layout().id!" [items]="visibleItems()" />
          }
          @if (canEdit() || canCopy()) {
            <app-button
              label="Personnaliser"
              icon="fa-solid fa-pencil"
              size="small"
              [outlined]="true"
              [loading]="copieEnCours()"
              (clicked)="edit()"
            />
          }
        </ng-container>
      </app-toolbar>

      <div class="dashboard-scroll">
        @if (config().items.length === 0) {
          <p class="text-center text-body-secondary py-5">Ce tableau de bord est vide.</p>
        } @else if (allowed() === null) {
          <app-skeleton height="320px" width="100%" />
        } @else if (visibleItems().length === 0) {
          <p class="text-center text-body-secondary py-5">Aucune tuile de ce tableau de bord n'est ouverte à votre profil.</p>
        } @else {
          <app-dashboard-grid [items]="visibleItems()" [availability]="availability()" [editable]="false" />
        }
      </div>
    </div>
  `,
  styles: `
    app-toolbar {
      flex-shrink: 0;
    }
    .dashboard-scroll {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      overscroll-behavior: contain;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardViewComponent {
  readonly layout = input.required<IDashboardLayout>();
  /** null tant que les droits ne sont pas connus : la grille attend, plutôt que d'afficher des refus. */
  protected readonly allowed = toSignal(
    inject(DashboardWidgetApiService)
      .allowed()
      .pipe(catchError(() => of<AllowedWidget[]>([]))),
    { initialValue: null },
  );
  protected readonly config = computed(() => parseLayoutConfig(this.layout().layoutConfig).config);
  protected readonly availability = computed(() => {
    const allowed = this.allowed() ?? [];
    return new Map(this.config().items.map(i => [i.id, widgetAvailability(i.widgetKey, allowed)]));
  });
  /**
   * En lecture, seules les tuiles affichables : sur un accueil imposé par rôle, un cadenas n'apprend rien à
   * l'utilisateur. La grille se tasse d'elle-même ; l'éditeur, lui, montre toutes les tuiles.
   */
  protected readonly visibleItems = computed(() => {
    const availability = this.availability();
    return this.config().items.filter(item => availability.get(item.id) === 'OK');
  });
  protected readonly copieEnCours = signal(false);
  protected readonly retourEnCours = signal(false);
  /** Tableau de bord système (accueil de son rôle) : « Personnaliser » en fait d'abord sa copie. */
  protected readonly canCopy = computed(() => !this.layout().userLogin && this.ability.can('access', 'dashboard-perso'));
  private readonly context = inject(DashboardContext);
  private readonly router = inject(Router);
  private readonly ability = inject(AbilityService);
  private readonly account = inject(AccountService).trackCurrentAccount();
  /** Seul le propriétaire, s'il a accès à l'éditeur, personnalise son accueil. */
  protected readonly canEdit = computed(
    () => this.layout().userLogin === this.account()?.login && this.ability.can('access', 'dashboard-perso'),
  );
  private readonly layoutApi = inject(DashboardLayoutApiService);
  private readonly resolver = inject(DashboardResolverService);
  private readonly notification = inject(NotificationService);
  private readonly confirmDialog = inject(NgbConfirmDialogService);

  constructor() {
    // la période enregistrée avec le dashboard est celle de l'ouverture
    effect(() => {
      const settings = this.config().context ?? DEFAULT_CONTEXT;
      untracked(() => this.context.apply(settings));
    });
  }

  protected edit(): void {
    // « Personnaliser » : l'éditeur s'ouvre directement en édition, « Ajouter une tuile » à portée de clic
    if (this.canEdit()) {
      this.router.navigate(['/dashboard', this.layout().id], { queryParams: { edition: 1 } });
      return;
    }
    // Copie personnelle du modèle, qui devient l'accueil, puis ouverture dans l'éditeur
    const modele = this.layout();
    this.copieEnCours.set(true);
    this.layoutApi
      .clone(modele.id!, modele.name ?? 'Mon tableau de bord')
      .pipe(
        map(res => res.body!),
        switchMap(copie => this.layoutApi.setAsDefault(copie.id!).pipe(map(() => copie))),
      )
      .subscribe({
        next: copie => {
          this.copieEnCours.set(false);
          // L'accueil résolu change : le retour à l'accueil montrera la copie
          this.resolver.reload().subscribe();
          this.router.navigate(['/dashboard', copie.id], { queryParams: { edition: 1 } });
        },
        error: (err: HttpErrorResponse) => {
          this.copieEnCours.set(false);
          this.notification.error(errorMessage(err, "Ce tableau de bord n'a pas pu être copié."));
        },
      });
  }

  /** Copie personnelle d'un modèle : la remet dans l'état du modèle, après confirmation (les retouches sont perdues). */
  protected revenirAuModele(): void {
    this.confirmDialog.onConfirm(
      () => {
        this.retourEnCours.set(true);
        this.layoutApi
          .revenirAuModele(this.layout().id!)
          .pipe(switchMap(() => this.resolver.reload()))
          .subscribe({
            complete: () => this.retourEnCours.set(false),
            error: (err: HttpErrorResponse) => {
              this.retourEnCours.set(false);
              this.notification.error(errorMessage(err, "Le tableau de bord n'a pas pu être remis à l'état du modèle."));
            },
          });
      },
      "Revenir au modèle d'origine",
      "Remettre ce tableau de bord dans l'état du modèle de l'officine ? Vos retouches (tuiles ajoutées, déplacées ou retirées) seront perdues.",
    );
  }
}
