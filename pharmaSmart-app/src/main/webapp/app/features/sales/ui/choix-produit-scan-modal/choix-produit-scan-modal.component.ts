import { ChangeDetectionStrategy, Component, ElementRef, inject } from '@angular/core';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { ProduitSearch } from '../../../../shared/model';
import { ButtonComponent } from '../../../../shared/ui';
import { formatCurrencyWithUnit } from '../../../../shared/utils/format-utils';

/**
 * Un code scanné désigne plusieurs produits : le caissier choisit lequel il sert. Rien n'est ajouté
 * d'office — en officine, servir le mauvais produit est le pire cas. Ferme avec le produit choisi,
 * rejette sur « Annuler » ou Échap.
 *
 * Au clavier : touches 1 à 9 pour choisir directement, ou flèches puis Entrée. Le focus initial est sur la
 * croix (premier élément focalisable) : un Entrée résiduel de la douchette annule au lieu de choisir.
 */
@Component({
  selector: 'app-choix-produit-scan-modal',
  template: `
    <div class="modal-header">
      <h5 class="modal-title"><i class="fa-solid fa-circle-question me-2"></i>Plusieurs produits pour ce code</h5>
      <button type="button" class="btn-close" aria-label="Fermer" (click)="annuler()"></button>
    </div>
    <div class="modal-body">
      <p class="mb-3">
        Le code <strong>{{ code }}</strong> correspond à {{ produits.length }} produits. Lequel servez-vous ?
      </p>
      <div class="list-group" role="group" aria-label="Produits correspondant au code scanné">
        @for (produit of produits; track produit.id; let i = $index) {
          <button
            type="button"
            class="list-group-item list-group-item-action d-flex align-items-center gap-3"
            [attr.data-produit]="produit.id"
            (click)="choisir(produit)"
          >
            @if (i < 9) {
              <kbd class="raccourci">{{ i + 1 }}</kbd>
            }
            <span class="flex-grow-1 text-start">
              <span class="d-block fw-semibold">{{ produit.libelle }}</span>
              <small class="text-body-secondary">
                {{ codeDe(produit) }}
                @if (produit.forme || produit.dosage) {
                  · {{ produit.forme }} {{ produit.dosage }}
                }
              </small>
            </span>
            <span class="text-end">
              <span class="d-block fw-semibold">{{ prix(produit) }}</span>
              <small [class.text-danger]="!produit.totalQuantity" [class.text-body-secondary]="produit.totalQuantity">
                Stock : {{ produit.totalQuantity ?? 0 }}
              </small>
            </span>
          </button>
        }
      </div>
    </div>
    <div class="modal-footer">
      <app-button
        data-action="annuler"
        icon="fa-solid fa-xmark"
        label="Annuler (Échap)"
        severity="secondary"
        [outlined]="true"
        (clicked)="annuler()"
      />
    </div>
  `,
  styleUrl: './choix-produit-scan-modal.component.scss',
  host: { '(keydown)': 'auClavier($event)' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonComponent],
})
export class ChoixProduitScanModalComponent {
  // Renseignés via componentInstance avant le premier rendu.
  code = '';
  produits: ProduitSearch[] = [];

  private readonly activeModal = inject(NgbActiveModal);
  private readonly hote = inject<ElementRef<HTMLElement>>(ElementRef);

  choisir(produit: ProduitSearch): void {
    this.activeModal.close(produit);
  }

  annuler(): void {
    this.activeModal.dismiss('annuler');
  }

  protected auClavier(event: KeyboardEvent): void {
    if (/^[1-9]$/.test(event.key)) {
      const produit = this.produits[Number(event.key) - 1];
      if (produit) {
        event.preventDefault();
        this.choisir(produit);
      }
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const options = Array.from(this.hote.nativeElement.querySelectorAll<HTMLElement>('[data-produit]'));
      const courant = options.indexOf(document.activeElement as HTMLElement);
      const suivant = event.key === 'ArrowDown' ? Math.min(courant + 1, options.length - 1) : Math.max(courant - 1, 0);
      options[suivant]?.focus();
      event.preventDefault();
    }
  }

  protected codeDe(produit: ProduitSearch): string {
    return produit.fournisseurProduit?.codeCip ?? produit.fournisseurProduit?.codeEan ?? produit.codeEanLabo ?? '';
  }

  protected prix(produit: ProduitSearch): string {
    return formatCurrencyWithUnit(produit.regularUnitPrice);
  }
}
