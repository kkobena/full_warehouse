import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { HttpResponse } from '@angular/common/http';
import { catchError, finalize, of, switchMap, tap } from 'rxjs';
import { InvoicePaymentItem, Reglement } from '../model/reglement.model';
import { ReglementService } from '../reglement.service';
import { DataTableComponent, DetailSectionComponent, IconFieldComponent } from '../../../shared/ui';
import { ChampRechercheTableauDirective, LigneNavigableDirective } from 'app/shared/ui/data-table/navigation-clavier-tableau';

/**
 * Les dossiers qu'un règlement de facture a soldés, en section de panneau de détail.
 *
 * <p>Affiché dans le panneau de droite de l'historique des règlements, et, pour un règlement groupé, sous la
 * facture choisie (`DetailGroupReglementComponent`). Ce n'est plus une modale : l'en-tête du règlement
 * (montants, mode, actions) appartient au panneau qui l'accueille.
 *
 * <p>`display: contents` : la section est un enfant direct de l'`app-detail-grid` qui l'entoure.
 */
@Component({
  selector: 'app-detail-single-reglement',
  imports: [ChampRechercheTableauDirective, DataTableComponent, DetailSectionComponent, IconFieldComponent, LigneNavigableDirective],
  templateUrl: './detail-single-reglement.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
})
export class DetailSingleReglementComponent {
  readonly reglement = input.required<Reglement>();
  /** Titre de la section ; le détail groupé y nomme la facture choisie. */
  readonly titre = input<string>('Dossiers de la facture');

  protected readonly dossiers = signal<InvoicePaymentItem[]>([]);
  protected readonly loading = signal(false);

  private readonly reglementService = inject(ReglementService);

  constructor() {
    // switchMap : passer vite d'un règlement à l'autre n'affiche jamais les dossiers du précédent.
    toObservable(this.reglement)
      .pipe(
        tap(() => {
          this.dossiers.set([]);
          this.loading.set(true);
        }),
        switchMap(reglement =>
          this.reglementService.getItems(reglement.id).pipe(
            catchError(() => of(null)),
            finalize(() => this.loading.set(false)),
          ),
        ),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe((res: HttpResponse<InvoicePaymentItem[]> | null) => this.dossiers.set(res?.body ?? []));
  }
}
