import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { ButtonComponent } from 'app/shared/ui';

/** Choix de l'utilisateur ; fermer la fenêtre (croix, Échap, « Continuer l'édition ») revient à rester en édition. */
export type ChoixQuitterEdition = 'enregistrer' | 'abandonner';

/**
 * « Terminer » avec des modifications non enregistrées : enregistrer, abandonner ou continuer. Sans cette question,
 * « Terminer » sortait de l'édition en gardant des modifications que rien n'avait enregistrées.
 */
@Component({
  selector: 'app-quitter-edition-modal',
  imports: [ButtonComponent],
  template: `
    <div class="modal-header">
      <h2 class="modal-title fs-5"><i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>Modifications non enregistrées</h2>
      <button type="button" class="btn-close" aria-label="Continuer l'édition" (click)="activeModal.dismiss()"></button>
    </div>

    <div class="modal-body">
      <p class="mb-0">Le tableau de bord a été modifié. Voulez-vous enregistrer ces modifications avant de terminer ?</p>
    </div>

    <div class="modal-footer">
      <app-button label="Continuer l'édition" severity="secondary" [text]="true" (clicked)="activeModal.dismiss()" />
      <app-button
        label="Abandonner les modifications"
        icon="fa-solid fa-arrow-rotate-left"
        severity="danger"
        [outlined]="true"
        (clicked)="activeModal.close('abandonner')"
      />
      <app-button label="Enregistrer et terminer" icon="fa-solid fa-check" (clicked)="activeModal.close('enregistrer')" />
    </div>
  `,
  // Même habillage que les autres fenêtres du tableau de bord : en-tête aux couleurs du thème actif
  styleUrl: './quitter-edition-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuitterEditionModalComponent {
  readonly activeModal = inject(NgbActiveModal);
}
