import { afterNextRender, Component, ElementRef, inject, signal, viewChild, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { ButtonComponent } from '../../../../shared/ui';

@Component({
  selector: 'app-ajustement-finalyse-modal',
  templateUrl: './ajustement-finalyse-modal.component.html',
  styleUrls: ['./ajustement-finalyse-modal.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, ButtonComponent],
})
export class AjustementFinalyseModalComponent {
  readonly activeModal = inject(NgbActiveModal);
  private commentaireInput = viewChild.required<ElementRef>('commentaireInput');
  protected commentaire = '';
  /** Vrai après une validation sans commentaire : le champ s'affiche en erreur. */
  protected readonly commentaireManquant = signal(false);

  constructor() {
    afterNextRender(() => {
      this.commentaireInput().nativeElement.focus();
    });
  }

  protected confirm(): void {
    if (!this.commentaire.trim()) {
      this.commentaireManquant.set(true);
      this.commentaireInput().nativeElement.focus();
      return;
    }
    this.activeModal.close(this.commentaire.trim());
  }

  protected cancel(): void {
    this.activeModal.dismiss();
  }
}
