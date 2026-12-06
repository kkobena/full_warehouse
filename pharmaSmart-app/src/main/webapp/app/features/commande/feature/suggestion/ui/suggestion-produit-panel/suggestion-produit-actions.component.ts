import { signal, Component, ChangeDetectionStrategy } from '@angular/core';
import { ICellRendererAngularComp } from 'ag-grid-angular';
import { NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import { ButtonComponent } from 'app/shared/ui';
import { SuggestionLigneEnrichie } from '../../data-access/suggestion-enrichie.model';

@Component({
  selector: 'app-suggestion-produit-actions',
  imports: [ButtonComponent, NgbTooltip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="d-flex gap-1">
      @if (showReset()) {
        <app-button
          [text]="true"
          [rounded]="true"
          severity="warn"
          icon="fa-solid fa-lock-open"
          ngbTooltip="Déverrouiller — laisser SEMOIS recalculer la quantité"
          placement="top"
          size="small"
          (clicked)="onReset($event)"
        />
      }
      @if (showCompare()) {
        <app-button
          [text]="true"
          [rounded]="true"
          severity="info"
          icon="fa-solid fa-magnifying-glass"
          ngbTooltip="Comparer les fournisseurs"
          placement="top"
          size="small"
          (clicked)="onCompare($event)"
        />
      }
      <app-button
        [text]="true"
        [rounded]="true"
        severity="danger"
        icon="fa-solid fa-trash"
        ngbTooltip="Retirer de la suggestion"
        placement="top"
        size="small"
        (clicked)="onDelete($event)"
      />
    </div>
  `,
})
export class SuggestionProduitActionsComponent implements ICellRendererAngularComp {
  private params!: any;
  protected readonly showReset = signal(false);
  protected readonly showCompare = signal(false);

  agInit(params: any): void {
    this.params = params;
    const ligne: SuggestionLigneEnrichie = params.data;
    this.showReset.set(!!ligne?.quantiteModifieeManuel);
    this.showCompare.set(!!ligne?.produitId);
  }

  refresh(): boolean {
    return false;
  }

  private get ligne(): SuggestionLigneEnrichie {
    return this.params.data;
  }

  private get parent(): any {
    return this.params.context.componentParent;
  }

  onReset(event: MouseEvent): void {
    event.stopPropagation();
    this.parent.onResetLigne(this.ligne);
    this.params.node.setDataValue('quantiteModifieeManuel', false);
    this.params.node.setDataValue('quantiteModifiee', false);
  }

  onCompare(event: MouseEvent): void {
    event.stopPropagation();
    this.parent.onComparerLigne(this.ligne);
  }

  onDelete(event: MouseEvent): void {
    event.stopPropagation();
    this.parent.onSupprimerLigne(this.ligne);
  }
}
