import { Component, computed, ElementRef, inject, signal, viewChild, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ICellRendererAngularComp } from 'ag-grid-angular';
import { ICellRendererParams } from 'ag-grid-community';
import { IOrderLine } from '../../../../../shared/model/order-line.model';
import { ILot } from '../../../../../shared/model/lot.model';
import { LotService } from '../../../../../entities/commande/lot/lot.service';
import { NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import { ButtonComponent } from 'app/shared/ui';
import { NotificationService } from '../../../../../shared/services/notification.service';
import { NgbConfirmDialogService } from '../../../../../shared/dialog/ngb-confirm-dialog/ngb-confirm-dialog.directive';
import { ErrorService } from '../../../../../shared/error.service';

@Component({
  selector: 'app-lot-inline-editor',
  imports: [CommonModule, FormsModule, ButtonComponent, NgbTooltip],
  template: `
    <div class="lie-wrap">
      <!-- Header -->
      <div class="lie-header">
        <div class="lie-header__info">
          <i class="fa-solid fa-box"></i>
          <span class="lie-produit">{{ line()?.produitLibelle }}</span>
          @if (remainingQty() > 0) {
            <span class="lie-badge lie-badge--warn">{{ remainingQty() }} restante(s)</span>
          } @else if (remainingUg() > 0) {
            <span class="lie-badge lie-badge--warn">{{ remainingUg() }} UG restante(s)</span>
          } @else {
            <span class="lie-badge lie-badge--ok"><i class="fa-solid fa-check me-1"></i>Complets</span>
          }
        </div>
        <app-button
          icon="fa-solid fa-xmark"
          [text]="true"
          [rounded]="true"
          size="small"
          severity="secondary"
          ngbTooltip="Fermer"
          placement="left"
          (clicked)="onClose()"
        />
      </div>

      <!-- Body -->
      <div class="lie-body">
        <!-- Liste des lots existants -->
        @if (lots().length > 0) {
          <table class="lie-table">
            <thead>
              <tr>
                <th>N° Lot</th>
                <th>Date péremption</th>
                <th class="lie-col-r text-end">Qté</th>
                @if (showUg()) {
                  <th class="lie-col-r text-end">UG</th>
                }
                <th class="lie-col-act text-end"></th>
              </tr>
            </thead>
            <tbody>
              @for (lot of lots(); track lot.id) {
                @if (editingLot()?.id === lot.id) {
                  <!-- Ligne en mode édition -->
                  <tr class="lie-row-editing">
                    <td>
                      <input
                        [ngModel]="editNumLot()"
                        (ngModelChange)="editNumLot.set($event)"
                        placeholder="N° lot"
                        class="lie-field lie-field--numlot"
                        (keydown.tab)="$event.stopPropagation()"
                        (keydown.enter)="onSaveEdit()"
                        (keydown.escape)="onCancelEdit()"
                      />
                    </td>
                    <td>
                      <input
                        [ngModel]="editExpiry()"
                        (ngModelChange)="editExpiry.set($event)"
                        placeholder="jj/MM/AAAA"
                        maxlength="10"
                        class="lie-field lie-field--expiry"
                        placeholder="MM/AAAA"
                        maxlength="7"
                        [class.lie-expiry-soon]="editExpiryWarning() === 'soon'"
                        [class.lie-expiry-critical]="editExpiryWarning() === 'critical'"
                        (ngModelChange)="onEditExpiryInput($event)"
                        (keydown.tab)="$event.stopPropagation()"
                        (keydown.enter)="onSaveEdit()"
                        (keydown.escape)="onCancelEdit()"
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        [ngModel]="editQty()"
                        (ngModelChange)="editQty.set($event)"
                        [min]="1"
                        [max]="editMaxQty()"
                        class="lie-field lie-field--qty"
                        (ngModelChange)="onEditQtyInput($event)"
                        (keydown.tab)="$event.stopPropagation()"
                        (keydown.enter)="onSaveEdit()"
                        (keydown.escape)="onCancelEdit()"
                      />
                    </td>
                    @if (showUg()) {
                      <td>
                        <input
                          type="number"
                          [ngModel]="editUg()"
                          (ngModelChange)="editUg.set($event)"
                          [min]="0"
                          [max]="editMaxUg()"
                          class="lie-field lie-field--ug"
                          (ngModelChange)="onEditUgInput($event)"
                          (keydown.tab)="$event.stopPropagation()"
                          (keydown.enter)="onSaveEdit()"
                          (keydown.escape)="onCancelEdit()"
                        />
                      </td>
                    }
                    <td class="lie-col-act">
                      <app-button
                        icon="fa-solid fa-check"
                        [text]="true"
                        [rounded]="true"
                        size="small"
                        severity="success"
                        ngbTooltip="Enregistrer"
                        placement="top"
                        [loading]="saving()"
                        [disabled]="!canSaveEdit()"
                        (clicked)="onSaveEdit()"
                      />
                      <app-button
                        icon="fa-solid fa-xmark"
                        [text]="true"
                        [rounded]="true"
                        size="small"
                        severity="secondary"
                        ngbTooltip="Annuler"
                        placement="top"
                        (clicked)="onCancelEdit()"
                      />
                    </td>
                  </tr>
                } @else {
                  <!-- Ligne normale -->
                  <tr>
                    <td>
                      <code class="lie-code">{{ lot.numLot }}</code>
                    </td>
                    <td [class.lie-expiry-soon]="isExpirySoon(lot)" [class.lie-expiry-critical]="isExpiryCritical(lot)">
                      {{ lot.expiryDate | date: 'dd/MM/yyyy' }}
                    </td>
                    <td class="lie-col-r">{{ lot.quantityReceived }}</td>
                    @if (showUg()) {
                      <td class="lie-col-r">{{ lot.ugQuantityReceived ?? 0 }}</td>
                    }
                    <td class="lie-col-act">
                      <app-button
                        icon="fa-solid fa-pencil"
                        [text]="true"
                        [rounded]="true"
                        size="small"
                        severity="info"
                        ngbTooltip="Modifier ce lot"
                        placement="top"
                        (clicked)="onStartEdit(lot)"
                      />
                      <app-button
                        icon="fa-solid fa-trash"
                        [text]="true"
                        [rounded]="true"
                        size="small"
                        severity="danger"
                        ngbTooltip="Supprimer ce lot"
                        placement="top"
                        (clicked)="onConfirmDelete(lot)"
                      />
                    </td>
                  </tr>
                }
              }
            </tbody>
          </table>
        }

        <!-- Formulaire d'ajout — visible uniquement si la quantité n'est pas couverte et pas en cours d'édition -->
        @if ((remainingQty() > 0 || isUgOnlyMode()) && !editingLot()) {
          <div class="lie-draft">
            <input
              #numLotInput
              [ngModel]="draftNumLot()"
              (ngModelChange)="draftNumLot.set($event)"
              placeholder="N° lot"
              class="lie-field lie-field--numlot"
              (keydown.tab)="$event.stopPropagation()"
              (keydown.enter)="onSaveDraft()"
            />
            <input
              [ngModel]="draftExpiry()"
              (ngModelChange)="draftExpiry.set($event)"
              placeholder="MM/AAAA"
              maxlength="7"
              class="lie-field lie-field--expiry"
              [class.lie-expiry-soon]="expiryWarning() === 'soon'"
              [class.lie-expiry-critical]="expiryWarning() === 'critical'"
              (ngModelChange)="onExpiryInput($event)"
              (keydown.tab)="$event.stopPropagation()"
              (keydown.enter)="onSaveDraft()"
            />
            <input
              type="number"
              [ngModel]="draftQty()"
              (ngModelChange)="draftQty.set($event)"
              [min]="isUgOnlyMode() ? 0 : 1"
              [max]="remainingQty()"
              [disabled]="isUgOnlyMode()"
              placeholder="Qté"
              class="lie-field lie-field--qty"
              (ngModelChange)="onQtyInput($event)"
              (keydown.tab)="$event.stopPropagation()"
              (keydown.enter)="onSaveDraft()"
            />
            @if (showUg()) {
              <input
                type="number"
                [ngModel]="draftUg()"
                (ngModelChange)="draftUg.set($event)"
                [min]="0"
                [max]="remainingUg()"
                placeholder="UG"
                class="lie-field lie-field--ug"
                (ngModelChange)="onUgInput($event)"
                (keydown.tab)="$event.stopPropagation()"
                (keydown.enter)="onSaveDraft()"
              />
            }
            <app-button
              icon="fa-solid fa-check"
              label="Ajouter"
              size="small"
              severity="success"
              [loading]="saving()"
              [disabled]="!canSave()"
              (clicked)="onSaveDraft()"
            />
          </div>
        }
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [
    `
      :host {
        display: block;
        height: 100%;
        background: #f0f9ff;
        border-top: 2px solid #7dd3fc;
        padding: 4px 10px 4px 16px;
        box-sizing: border-box;
      }

      .lie-wrap {
        display: flex;
        flex-direction: column;
        height: 100%;
        gap: 4px;
      }

      .lie-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 2px 0 4px;
        border-bottom: 1px solid #bae6fd;
        flex-shrink: 0;

        &__info {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 0.8rem;
          font-weight: 600;
          color: #0369a1;
        }
      }

      .lie-produit {
        font-size: 0.79rem;
      }

      .lie-badge {
        font-size: 0.68rem;
        padding: 1px 7px;
        border-radius: 10px;

        &--warn {
          background: #fef3c7;
          color: #b45309;
          font-weight: 700;
        }

        &--ok {
          background: #d1fae5;
          color: #065f46;
        }
      }

      .lie-body {
        flex: 1;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 4px;
        min-height: 0;
      }

      .lie-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 0.77rem;

        th {
          background: #e0f2fe;
          padding: 3px 6px;
          text-align: left;
          font-weight: 600;
          font-size: 0.71rem;
          color: #0369a1;
          white-space: nowrap;
        }

        td {
          padding: 2px 4px;
          border-bottom: 1px solid #f0f9ff;
          font-size: 0.77rem;
          vertical-align: middle;
        }

        tr:last-child td {
          border-bottom: none;
        }
      }

      .lie-row-editing {
        background: #fffbeb;
      }

      .lie-col-r {
        text-align: right;
      }

      .lie-col-act {
        text-align: right;
        padding: 0;
        white-space: nowrap;
      }

      .lie-code {
        font-family: monospace;
        font-size: 0.77rem;
        color: #0f172a;
      }

      .lie-expiry-soon {
        color: #b45309;
        font-weight: 600;
      }

      .lie-expiry-critical {
        color: #dc2626;
        font-weight: 700;
      }

      .lie-draft {
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 4px 0;
        border-top: 1px dashed #93c5fd;
        flex-shrink: 0;
        flex-wrap: wrap;
      }

      .lie-field {
        height: 28px;
        font-size: 0.77rem;
        padding: 0 6px;
        border-radius: 4px;

        &--numlot {
          width: 110px;
        }

        &--expiry {
          width: 108px;
        }

        &--qty {
          width: 58px;
        }

        &--ug {
          width: 52px;
        }
      }
    `,
  ],
})
export class LotInlineEditorComponent implements ICellRendererAngularComp {
  private readonly numLotInput = viewChild<ElementRef<HTMLInputElement>>('numLotInput');

  private readonly lotService = inject(LotService);
  private readonly notify = inject(NotificationService);
  private readonly confirmDialog = inject(NgbConfirmDialogService);
  private readonly errorService = inject(ErrorService);

  protected readonly line = signal<IOrderLine | null>(null);
  protected readonly lots = signal<ILot[]>([]);
  protected readonly saving = signal(false);
  protected readonly editingLot = signal<ILot | null>(null);
  protected readonly expiryWarning = signal<'none' | 'soon' | 'critical'>('none');
  protected readonly editExpiryWarning = signal<'none' | 'soon' | 'critical'>('none');

  // Draft fields (new lot)
  protected readonly draftNumLot = signal('');
  protected readonly draftExpiry = signal('');
  protected readonly draftQty = signal<number | null>(null);
  protected readonly draftUg = signal<number | null>(null);

  // Edit fields (existing lot)
  protected readonly editNumLot = signal('');
  protected readonly editExpiry = signal('');
  protected readonly editQty = signal<number | null>(null);
  protected readonly editUg = signal<number | null>(null);

  protected readonly remainingQty = computed(() => {
    const line = this.line();
    const total = line?.quantityReceivedTmp ?? line?.quantityReceived ?? line?.quantityRequested ?? 0;
    return total - this.lots().reduce((s, l) => s + (l.quantityReceived ?? 0), 0);
  });

  protected readonly remainingUg = computed(() => {
    const total = this.line()?.freeQty ?? 0;
    return total - this.lots().reduce((s, l) => s + (l.ugQuantityReceived ?? 0), 0);
  });

  /** Vrai quand toutes les unités reçues sont couvertes mais il reste des UG à affecter. */
  protected readonly isUgOnlyMode = computed(() => this.remainingQty() === 0 && this.remainingUg() > 0);

  /** Quantité max autorisée lors de l'édition = restant + qté actuelle du lot édité */
  protected readonly editMaxQty = computed(() => {
    const e = this.editingLot();
    return e ? this.remainingQty() + (e.quantityReceived ?? 0) : 0;
  });

  /** UG max autorisée lors de l'édition = restant UG + UG actuelle du lot édité */
  protected readonly editMaxUg = computed(() => {
    const e = this.editingLot();
    return e ? this.remainingUg() + (e.ugQuantityReceived ?? 0) : 0;
  });

  protected readonly showUg = computed(() => (this.line()?.freeQty ?? 0) > 0);

  protected canSave(): boolean {
    if (!this.draftNumLot() || !this.draftExpiry() || this.saving()) return false;
    if (this.isUgOnlyMode()) return (this.draftUg() ?? 0) > 0;
    return (this.draftQty() ?? 0) > 0;
  }

  protected canSaveEdit(): boolean {
    return !!this.editNumLot() && !!this.editExpiry() && (this.editQty() ?? 0) > 0 && !this.saving();
  }

  private params!: ICellRendererParams;

  agInit(params: ICellRendererParams): void {
    this.params = params;
    const line = params.data.__line as IOrderLine;
    this.line.set(line);
    this.lots.set([...(line.lots ?? [])]);
    if (this.isUgOnlyMode()) {
      this.draftQty.set(0);
      this.draftUg.set(this.remainingUg());
    } else {
      const total = line.quantityReceivedTmp ?? line.quantityReceived ?? line.quantityRequested ?? 0;
      const covered = (line.lots ?? []).reduce((s, l) => s + (l.quantityReceived ?? 0), 0);
      this.draftQty.set(Math.max(1, total - covered));
    }
    // Focus automatique sur le champ N° lot après rendu
    setTimeout(() => this.numLotInput()?.nativeElement.focus(), 80);
  }

  refresh(): boolean {
    return false;
  }

  // ── Saisie lot ──────────────────────────────────────────────────────────────

  protected onQtyInput(v: number | null): void {
    const max = this.remainingQty();
    if ((v ?? 0) > max) this.draftQty.set(max);
  }

  protected onUgInput(v: number | null): void {
    const max = this.remainingUg();
    if ((v ?? 0) > max) this.draftUg.set(max);
  }

  protected onExpiryInput(value: string): void {
    this.draftExpiry.set(this.autoFormat(value));
    this.expiryWarning.set(this.calcWarning(this.draftExpiry()));
  }

  protected onSaveDraft(): void {
    const line = this.line();
    if (!line || !this.draftNumLot() || !this.draftExpiry()) return;
    if (!this.isUgOnlyMode() && !(this.draftQty() ?? 0)) return;

    const qty = this.draftQty()!;
    const max = this.remainingQty();
    if (qty > max) {
      this.notify.error(`Quantité (${qty}) dépasse le restant (${max})`, 'Lot');
      return;
    }

    const ug = this.draftUg() ?? 0;
    const maxUg = this.remainingUg();
    if (ug > maxUg) {
      this.notify.error(`UG (${ug}) dépasse le restant UG (${maxUg})`, 'Lot');
      return;
    }

    const expiryDate = this.formatExpiry(this.draftExpiry());
    if (!expiryDate) {
      this.notify.error('Format date invalide. Utilisez jj/MM/AAAA (ex: 01/06/2026)', 'Lot');
      return;
    }
    if (this.lots().some(l => l.numLot === this.draftNumLot())) {
      this.notify.error(`Le lot "${this.draftNumLot()}" est déjà enregistré pour cette ligne`, 'Lot doublon');
      return;
    }

    this.saving.set(true);
    this.lotService
      .addLot({
        numLot: this.draftNumLot(),
        expiryDate,
        quantityReceived: qty,
        ugQuantityReceived: ug,
        receiptItemId: line.orderLineId,
      })
      .subscribe({
        next: res => {
          const saved = res.body!;
          const updated = [...this.lots(), saved];
          this.lots.set(updated);
          this.draftNumLot.set('');
          this.draftExpiry.set('');
          this.expiryWarning.set('none');
          this.saving.set(false);
          const rem = this.remainingQty();
          const remUg = this.remainingUg();
          if (rem <= 0 && remUg > 0) {
            this.draftQty.set(0);
            this.draftUg.set(remUg);
          } else {
            this.draftQty.set(rem > 0 ? rem : null);
            this.draftUg.set(null);
          }
          this.params.context.componentParent.onLotSaved(line, updated);
          if (rem <= 0 && remUg <= 0) setTimeout(() => this.params.context.componentParent.onCollapseRow(line), 600);
        },
        error: err => {
          this.saving.set(false);
          this.notify.error(this.errorService.getErrorMessage(err) ?? "Erreur lors de l'enregistrement", 'Lot');
        },
      });
  }

  // ── Édition inline ──────────────────────────────────────────────────────────

  protected onStartEdit(lot: ILot): void {
    this.editingLot.set(lot);
    this.editNumLot.set(lot.numLot ?? '');
    this.editExpiry.set(lot.expiryDate ? this.isoToDisplay(lot.expiryDate) : '');
    this.editQty.set(lot.quantityReceived ?? null);
    this.editUg.set(lot.ugQuantityReceived ?? null);
    this.editExpiryWarning.set(this.calcWarning(this.editExpiry()));
  }

  protected onCancelEdit(): void {
    this.editingLot.set(null);
  }

  protected onEditExpiryInput(value: string): void {
    this.editExpiry.set(this.autoFormat(value));
    this.editExpiryWarning.set(this.calcWarning(this.editExpiry()));
  }

  protected onEditQtyInput(v: number | null): void {
    const max = this.editMaxQty();
    if ((v ?? 0) > max) this.editQty.set(max);
  }

  protected onEditUgInput(v: number | null): void {
    const max = this.editMaxUg();
    if ((v ?? 0) > max) this.editUg.set(max);
  }

  protected onSaveEdit(): void {
    const editing = this.editingLot();
    if (!editing || !this.editNumLot() || !this.editExpiry() || !(this.editQty() ?? 0)) return;

    const qty = this.editQty()!;
    if (qty > this.editMaxQty()) {
      this.notify.error(`Quantité (${qty}) dépasse le maximum autorisé (${this.editMaxQty()})`, 'Lot');
      return;
    }

    const ug = this.editUg() ?? 0;
    if (ug > this.editMaxUg()) {
      this.notify.error(`UG (${ug}) dépasse le maximum autorisé (${this.editMaxUg()})`, 'Lot');
      return;
    }

    const expiryDate = this.formatExpiry(this.editExpiry());
    if (!expiryDate) {
      this.notify.error('Format date invalide. Utilisez jj/MM/AAAA', 'Lot');
      return;
    }

    this.saving.set(true);
    this.lotService
      .editLot({
        ...editing,
        numLot: this.editNumLot(),
        expiryDate,
        quantityReceived: qty,
        ugQuantityReceived: ug,
      })
      .subscribe({
        next: res => {
          const saved = res.body!;
          const updated = this.lots().map(l => (l.id === saved.id ? saved : l));
          this.lots.set(updated);
          this.editingLot.set(null);
          this.saving.set(false);
          this.params.context.componentParent.onLotSaved(this.line()!, updated);
        },
        error: err => {
          this.saving.set(false);
          this.notify.error(this.errorService.getErrorMessage(err) ?? "Erreur lors de l'enregistrement", 'Lot');
        },
      });
  }

  // ── Suppression ─────────────────────────────────────────────────────────────

  protected onConfirmDelete(lot: ILot): void {
    this.confirmDialog.onConfirm(
      () => this.doDeleteLot(lot),
      'Suppression de lot',
      `Supprimer le lot <strong>${lot.numLot}</strong> (qté&nbsp;: ${lot.quantityReceived}) ?`,
      'fa-solid fa-trash',
    );
  }

  private doDeleteLot(lot: ILot): void {
    if (!lot.id) return;
    this.lotService.remove(lot.id).subscribe({
      next: () => {
        const updated = this.lots().filter(l => l.id !== lot.id);
        this.lots.set(updated);
        const rem = this.remainingQty();
        this.draftQty.set(rem > 0 ? rem : 1);
        this.params.context.componentParent.onLotSaved(this.line()!, updated);
      },
    });
  }

  protected onClose(): void {
    this.params.context.componentParent.onCollapseRow(this.line());
  }

  // ── Helpers ──────────────────────────────────────────────────────────────────

  protected isExpirySoon(lot: ILot): boolean {
    if (!lot.expiryDate) return false;
    const m = (new Date(lot.expiryDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24 * 30.44);
    return m >= 3 && m < 6;
  }

  protected isExpiryCritical(lot: ILot): boolean {
    if (!lot.expiryDate) return false;
    const m = (new Date(lot.expiryDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24 * 30.44);
    return m < 3;
  }

  // Format pharmaceutique standard : MM/AAAA (imprimé sur l'emballage, directive 2001/83/CE)
  private autoFormat(value: string): string {
    const d = value.replace(/\D/g, '').slice(0, 6);
    if (d.length <= 2) return d;
    return `${d.slice(0, 2)}/${d.slice(2)}`;
  }

  private calcWarning(value: string): 'none' | 'soon' | 'critical' {
    const parsed = this.parseExpiry(value);
    if (!parsed) return 'none';
    const months = (parsed.getTime() - Date.now()) / (1000 * 60 * 60 * 24 * 30.44);
    return months < 3 ? 'critical' : months < 6 ? 'soon' : 'none';
  }

  private isoToDisplay(iso: string): string {
    // "YYYY-MM-DD" → "MM/YYYY"
    const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? `${m[2]}/${m[1]}` : iso;
  }

  private parseExpiry(value: string): Date | null {
    // Accepte MM/YYYY (format pharmaceutique)
    const m = value.match(/^(\d{1,2})\/(\d{4})$/);
    if (!m) return null;
    const mo = parseInt(m[1], 10);
    const yr = parseInt(m[2], 10);
    if (mo < 1 || mo > 12 || yr < 2000) return null;
    // Convention FEFO : dernier jour du mois
    return new Date(yr, mo, 0);
  }

  private formatExpiry(value: string): string | null {
    // "MM/YYYY" → "YYYY-MM-DD" (dernier jour du mois, convention FEFO)
    const m = value.match(/^(\d{1,2})\/(\d{4})$/);
    if (!m) return null;
    const mo = parseInt(m[1], 10);
    const yr = parseInt(m[2], 10);
    if (mo < 1 || mo > 12 || yr < 2000) return null;
    const lastDay = new Date(yr, mo, 0).getDate();
    return `${yr}-${String(mo).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  }
}
