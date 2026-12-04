import { NgbModal, NgbModalRef } from '@ng-bootstrap/ng-bootstrap';

/**
 * Ouvre un composant dans une modale centrée, statique, et lui passe ses entrées.
 * Venu de l'ancien `entities/sales/selling-home/sale-helper.ts` (lot 11).
 */
export function showCommonModal<T>(
  modalService: NgbModal,
  component: new (...args: any[]) => T,
  componentInputs: Partial<T>,
  onClose?: (reason: any) => void,
  size?: string,
  modalDialogClass?: string,
  onDismiss?: (dismis: any) => void,
): void {
  const modalRef: NgbModalRef = modalService.open(component, {
    backdrop: 'static',
    centered: true,
    size: size || 'lg',
    modalDialogClass,
    // Un composant qui expose `confirmerFermeture()` peut retenir la fermeture (Échap, bouton Annuler) :
    // une saisie longue ne se perd pas sur un geste involontaire. Les autres ne sont pas concernés.
    beforeDismiss() {
      const instance = modalRef.componentInstance as { confirmerFermeture?: () => boolean | Promise<boolean> };
      return typeof instance?.confirmerFermeture === 'function' ? instance.confirmerFermeture() : true;
    },
  });

  Object.assign(modalRef.componentInstance, componentInputs);

  if (onClose || onDismiss) {
    modalRef.result.then(onClose, onDismiss);
  }
}
