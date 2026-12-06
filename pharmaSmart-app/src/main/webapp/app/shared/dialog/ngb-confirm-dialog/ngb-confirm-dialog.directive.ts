import { inject, Injectable, NgZone } from '@angular/core';
import { NgbModal, NgbModalRef } from '@ng-bootstrap/ng-bootstrap';
import { NgbConfirmDialogContentComponent } from './ngb-confirm-dialog.component';

/**
 * Expose la même API (onConfirm, onWarn) pour faciliter la migration progressive.
 *
 * Usage :
 *   readonly confirmDialog = inject(NgbConfirmDialogService);
 *   this.confirmDialog.onConfirm(() => { ... }, 'Titre', 'Message');
 */
@Injectable({ providedIn: 'root' })
export class NgbConfirmDialogService {
  private readonly modalService = inject(NgbModal);
  private readonly zone = inject(NgZone);
  private activeModalRef: NgbModalRef | null = null;

  onConfirm(acceptHandler: () => void, header?: string, message?: string, icon?: string, rejectHandler?: () => void): void {
    this.openModal(
      { header, message, icon },
      () => acceptHandler(),
      () => rejectHandler?.(),
    );
  }

  onWarn(rejectHandler: () => void, message?: string, header?: string, icon?: string): void {
    this.openModal(
      { header, message, icon: icon || 'fa-solid fa-triangle-exclamation' },
      () => rejectHandler(),
      () => rejectHandler(),
    );
  }

  private openModal(config: { header?: string; message?: string; icon?: string }, onAccept: () => void, onReject: () => void): void {
    // Fermer uniquement le modal confirm précédent (pas les autres modals NgbModal)
    if (this.activeModalRef) {
      this.activeModalRef.dismiss('replaced');
      this.activeModalRef = null;
    }

    // NgZone.run garantit la change detection quand appelé depuis un effect() Angular
    this.zone.run(() => {
      const modalRef = this.modalService.open(NgbConfirmDialogContentComponent, {
        backdrop: 'static',
        centered: true,
        windowClass: 'confirm-dialog-modal',
      });
      this.activeModalRef = modalRef;

      const instance = modalRef.componentInstance as NgbConfirmDialogContentComponent;
      instance.header = config.header || '';
      instance.message = config.message || '';
      if (config.icon) {
        instance.icon = config.icon;
      }

      // En se fermant, la boîte rend le focus au champ qui l'avait avant elle — par un
      // `setTimeout`, programmé avant que le résultat ne soit livré. La suite (une modale qui
      // s'ouvre, un champ à remplir) passe donc après ce rendu, sinon il lui reprendrait le focus.
      const apresLeRenduDuFocus = (suite: () => void) => (): void => {
        if (this.activeModalRef === modalRef) {
          this.activeModalRef = null;
        }
        setTimeout(() => this.zone.run(suite));
      };
      modalRef.result.then(apresLeRenduDuFocus(onAccept), apresLeRenduDuFocus(onReject));
    });
  }
}
