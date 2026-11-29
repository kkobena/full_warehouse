import { ChangeDetectionStrategy, Component, computed, effect, inject, input, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PharmaDatePickerComponent } from 'app/shared/date-picker/pharma-date-picker.component';
import { AppPillOption, PillSelectorComponent } from 'app/shared/ui/pill-selector/pill-selector.component';
import { JournalRemisesFiltresStore } from '../../data-access/journal-remises-filtres.store';
import { NATURE_VENTE_LIBELLES, NatureJournal, NatureVente, ORIGINE_LIBELLES, OrigineRemise } from '../../models/journal-remises.model';

/**
 * Les origines qu'un journal peut contenir. Une ligne du journal des promotions porte une promotion,
 * seule ou cumulée ; une ligne des remises produit, une remise de grille, seule ou cumulée. Proposer
 * l'autre origine ne mènerait qu'à une page vide.
 */
const ORIGINES_PAR_JOURNAL: Partial<Record<NatureJournal, OrigineRemise[]>> = {
  PROMOTIONS: ['PROMOTION', 'CUMUL'],
  REMISES: ['REMISE_PRODUIT', 'CUMUL'],
};

/**
 * La barre de filtres d'un onglet du journal, à projeter dans `[toolbarFilters]`. Elle écrit dans
 * l'état partagé des onglets, qui se rechargent aussitôt.
 */
@Component({
  selector: 'app-journal-filtres',
  imports: [FormsModule, PharmaDatePickerComponent, PillSelectorComponent],
  template: `
    <div class="pharma-toolbar-filters flex-wrap gap-2">
      <pharma-date-picker
        (ngModelChange)="filtres.du.set($event)"
        [id]="idPrefixe() + '-du'"
        [labelPosition]="'inline'"
        [maxDate]="filtres.au()"
        [ngModel]="filtres.du()"
        label="Du"
      />
      <pharma-date-picker
        (ngModelChange)="filtres.au.set($event)"
        [id]="idPrefixe() + '-au'"
        [labelPosition]="'inline'"
        [minDate]="filtres.du()"
        [ngModel]="filtres.au()"
        label="Au"
      />
      <app-pill-selector
        (ngModelChange)="filtres.natureVente.set($event)"
        [items]="naturesVente"
        [ngModel]="filtres.natureVente()"
        ariaLabel="Nature de la vente"
      />
      @if (origines().length) {
        <app-pill-selector
          (ngModelChange)="filtres.origine.set($event)"
          [items]="origines()"
          [ngModel]="filtres.origine()"
          ariaLabel="Origine de la remise"
        />
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class JournalFiltresComponent {
  /** Préfixe des identifiants de champ : deux onglets ouverts n'en partagent pas. */
  readonly idPrefixe = input.required<string>();
  /**
   * Le journal filtré : il décide des origines proposées. Aucune pour les UG ni pour la synthèse,
   * où l'origine d'une remise n'a pas de sens.
   */
  readonly nature = input<NatureJournal | null>(null);

  protected readonly filtres = inject(JournalRemisesFiltresStore);

  protected readonly naturesVente: AppPillOption[] = [
    { label: 'Toutes ventes', value: null },
    ...(Object.keys(NATURE_VENTE_LIBELLES) as NatureVente[]).map(n => ({ label: NATURE_VENTE_LIBELLES[n], value: n })),
  ];

  protected readonly origines = computed<AppPillOption[]>(() => {
    const possibles = this.originesPossibles();
    if (!possibles.length) {
      return [];
    }
    return [
      { label: 'Toutes origines', value: null },
      ...possibles.map(o => ({ label: o === 'CUMUL' ? 'Cumul' : ORIGINE_LIBELLES[o], value: o })),
    ];
  });

  private readonly originesPossibles = computed(() => {
    const nature = this.nature();
    return (nature && ORIGINES_PAR_JOURNAL[nature]) ?? [];
  });

  constructor() {
    // Le filtre est partagé par les onglets : « Promotion » choisi sur les promotions n'a pas de sens
    // sur les remises produit. On revient alors à toutes les origines ; « Cumul » vaut des deux côtés.
    effect(() => {
      const possibles = this.originesPossibles();
      untracked(() => {
        const origine = this.filtres.origine();
        if (possibles.length && origine && !possibles.includes(origine)) {
          this.filtres.origine.set(null);
        }
      });
    });
  }
}
