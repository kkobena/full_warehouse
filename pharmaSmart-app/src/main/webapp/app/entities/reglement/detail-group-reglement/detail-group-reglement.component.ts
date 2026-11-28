import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { HttpResponse } from '@angular/common/http';
import { catchError, finalize, of, switchMap, tap } from 'rxjs';
import { ReglementService } from '../reglement.service';
import { Reglement } from '../model/reglement.model';
import { DataTableComponent, DetailSectionComponent } from '../../../shared/ui';
import { LigneNavigableDirective } from 'app/shared/ui/data-table/navigation-clavier-tableau';
import { DetailSingleReglementComponent } from '../detail-single-reglement/detail-single-reglement.component';

/**
 * Détail d'un règlement groupé, en sections de panneau : les factures qu'il a soldées, puis les dossiers de
 * celle qu'on choisit — ceux-ci par `DetailSingleReglementComponent`, le même détail qu'un règlement simple.
 *
 * <p>Ce n'est plus une modale : l'en-tête du règlement appartient au panneau qui l'accueille.
 * `display: contents` : les sections sont des enfants directs de l'`app-detail-grid` qui l'entoure.
 */
@Component({
  selector: 'jhi-detail-group-reglement',
  imports: [DataTableComponent, DetailSectionComponent, DetailSingleReglementComponent, LigneNavigableDirective],
  templateUrl: './detail-group-reglement.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
})
export class DetailGroupReglementComponent {
  readonly reglement = input.required<Reglement>();

  protected readonly factures = signal<Reglement[]>([]);
  protected readonly factureChoisie = signal<Reglement | null>(null);
  protected readonly loading = signal(false);

  private readonly reglementService = inject(ReglementService);

  constructor() {
    toObservable(this.reglement)
      .pipe(
        tap(() => {
          this.factures.set([]);
          this.factureChoisie.set(null);
          this.loading.set(true);
        }),
        switchMap(reglement =>
          this.reglementService.getGroupItems(reglement.id).pipe(
            catchError(() => of(null)),
            finalize(() => this.loading.set(false)),
          ),
        ),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe((res: HttpResponse<Reglement[]> | null) => this.factures.set(res?.body ?? []));
  }

  protected choisirFacture(facture: Reglement): void {
    if (this.factureChoisie()?.id?.id !== facture.id?.id) {
      this.factureChoisie.set(facture);
    }
  }
}
