import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { Facture } from '../facture.model';
import { GroupeFactureDetailComponent } from './groupe-facture-detail.component';

@Component({
  selector: 'jhi-groupe-facture-detail-dialog',
  imports: [GroupeFactureDetailComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './groupe-facture-detail-dialog.component.html',
  // Le thème commun des modales : en-tête aux couleurs de l'application, corps et pied.
  styles: [
    `
      @use 'app/shared/scss/modal-theme' as *;

      :host {
        @include modal-theme;
      }
    `,
  ],
})
export class GroupeFactureDetailDialogComponent {
  activeModal = inject(NgbActiveModal);
  facture: Facture | null = null;

  cancel(): void {
    this.activeModal.dismiss();
  }
}
