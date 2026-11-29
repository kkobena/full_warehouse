import { HttpErrorResponse, HttpResponse } from '@angular/common/http';
import { signal, Component, inject, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { FormBuilder, FormControl, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { Observable } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { Delivery, IDelivery } from 'app/shared/model/delevery.model';
import { ICommande } from 'app/shared/model/commande.model';
import { DeliveryService } from '../../../../../entities/commande/delevery/delivery.service';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import type { NgbDateStruct } from '@ng-bootstrap/ng-bootstrap';
import { NotificationService } from 'app/shared/services/notification.service';
import { ErrorService } from 'app/shared/error.service';
import { NgxSpinnerModule, NgxSpinnerService } from 'ngx-spinner';
import { ButtonComponent, CardComponent, InputNumberComponent, KeyFilterDirective } from 'app/shared/ui';
import { PharmaDatePickerComponent } from 'app/shared/date-picker/pharma-date-picker.component';
import { NGB_DATE_TO_ISO } from 'app/shared/util/warehouse-util';
import {
  BornesDateDeLivraison,
  bornesDateDeLivraison,
  dateIsoVersNgbDate,
  validateurDateDeLivraison,
} from 'app/shared/util/date-livraison';

@Component({
  selector: 'app-form-delivery',
  templateUrl: './delivery-modal.component.html',
  styleUrls: ['./form-delevery.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    ButtonComponent,
    RouterModule,
    FormsModule,
    ReactiveFormsModule,
    CardComponent,
    KeyFilterDirective,
    PharmaDatePickerComponent,
    NgxSpinnerModule,
    InputNumberComponent,
  ],
})
export class DeliveryModalComponent implements OnInit {
  header = '';
  commande: ICommande;
  isEdit = false;
  protected readonly isSaving = signal(false);
  protected blockSpace = /^[a-zA-Z0-9_\-]+$/;
  protected fb = inject(FormBuilder);
  /** De la création du bon à aujourd'hui : bornes du sélecteur et du validateur. */
  protected readonly bornes = signal<BornesDateDeLivraison>(bornesDateDeLivraison({}));
  protected editForm = this.fb.group({
    id: new FormControl<number | null>(null, {}),
    receiptReference: new FormControl<string | null>(null, {
      validators: [Validators.required],
      nonNullable: true,
    }),
    receiptDate: new FormControl<NgbDateStruct | null>(null, {
      validators: [Validators.required, validateurDateDeLivraison(() => this.bornes())],
    }),
    receiptAmount: new FormControl<number | null>(null, {
      validators: [Validators.min(0), Validators.required],
      nonNullable: true,
    }),
    taxAmount: new FormControl<number | null>(null, {
      validators: [Validators.min(0), Validators.required],
      nonNullable: true,
    }),
  });
  private readonly entityService = inject(DeliveryService);
  private readonly activeModal = inject(NgbActiveModal);
  private readonly spinner = inject(NgxSpinnerService);
  private readonly notificationService = inject(NotificationService);
  private readonly errorService = inject(ErrorService);

  ngOnInit(): void {
    this.bornes.set(bornesDateDeLivraison(this.commande));
    this.updateForm(this.commande);
    this.editForm
      .get('receiptAmount')
      .setValidators([Validators.min(this.commande.grossAmount), Validators.max(this.commande.grossAmount)]);
    this.editForm.get('receiptAmount').updateValueAndValidity();
  }

  updateForm(entity: ICommande): void {
    this.editForm.patchValue({
      id: entity.id,
      receiptReference: entity.receiptReference,
      receiptAmount: entity.grossAmount,
      taxAmount: entity.taxAmount,
      // la date du jour par défaut : un bon se saisit le plus souvent le jour de sa livraison
      receiptDate: dateIsoVersNgbDate(entity.receiptDate) ?? this.bornes().max,
    });
    this.editForm.get('receiptDate').updateValueAndValidity();
  }

  save(): void {
    this.isSaving.set(true);
    const entity = this.createFrom();
    this.spinner.show();
    if (this.isEdit) {
      this.subscribeToSaveResponse(this.entityService.update(entity));
    } else {
      this.subscribeToSaveResponse(this.entityService.create(entity));
    }
  }

  cancel(): void {
    this.activeModal.dismiss();
  }

  protected subscribeToSaveResponse(result: Observable<HttpResponse<IDelivery>>): void {
    result
      .pipe(
        finalize(() => {
          this.spinner.hide();
          this.isSaving.set(false);
        }),
      )
      .subscribe({
        next: (res: HttpResponse<IDelivery>) => this.onSaveSuccess(res.body),
        error: err => this.onSaveError(err),
      });
  }

  private onSaveSuccess(response: IDelivery | null): void {
    this.activeModal.close(response);
  }

  private onSaveError(err: HttpErrorResponse): void {
    this.notificationService.error(this.errorService.getErrorMessage(err), 'Erreur');
  }

  private createFrom(): IDelivery {
    return {
      ...new Delivery(),
      id: this.commande.id,
      commandeId: this.commande.commandeId,
      receiptReference: this.editForm.get(['receiptReference']).value,
      receiptDate: NGB_DATE_TO_ISO(this.editForm.get('receiptDate').value),
      receiptAmount: this.editForm.get(['receiptAmount']).value,
      taxAmount: this.editForm.get(['taxAmount']).value,
      orderReference: this.commande.orderReference,
    };
  }
}
