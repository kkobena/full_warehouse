import { ModalDeplacableDirective } from 'app/shared/utils/modal-deplacable.directive';
import { Component, computed, DestroyRef, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ButtonComponent, CardComponent, CheckboxComponent, InputNumberComponent, SelectSearchComponent } from '../../../../shared/ui';
import {
  IRetourClientResult,
  ISaleForRetour,
  estRetournable,
  ISaleLineForRetour,
  ModeReglementRetour,
  montantRetour,
  MotifRetourClient,
  RetourClientApiService,
  RetourClientRequest,
} from '../../data-access/services/retour-client-api.service';
import { ISales } from '../../../../shared/model';
import { DevisePipe } from 'app/shared/utils/devise';

type RetourLine = ISaleLineForRetour & {
  emballageIntact: boolean;
  numLotLisible: boolean;
  datePeremptionValide: boolean;
};

@Component({
  selector: 'app-retour-client-modal',
  templateUrl: './retour-client-modal.component.html',
  styleUrl: './retour-client-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ModalDeplacableDirective,
    CommonModule,
    FormsModule,
    ButtonComponent,
    SelectSearchComponent,
    InputNumberComponent,
    CheckboxComponent,
    CardComponent,
    DevisePipe,
  ],
})
export class RetourClientModalComponent {
  readonly activeModal = inject(NgbActiveModal);
  private readonly api = inject(RetourClientApiService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly saleLoading = signal(false);
  protected readonly saleError = signal<string | null>(null);
  protected readonly currentSale = signal<ISaleForRetour | null>(null);
  protected readonly selectedLines = signal<RetourLine[]>([]);

  protected readonly motif = signal<MotifRetourClient | null>(null);
  protected readonly modeReglement = signal<ModeReglementRetour | null>(null);
  protected readonly commentaire = signal('');
  protected readonly avecEchange = signal(false);

  protected readonly submitLoading = signal(false);
  protected readonly submitError = signal<string | null>(null);
  protected readonly retourResult = signal<IRetourClientResult | null>(null);

  protected readonly motifOptions: { label: string; value: MotifRetourClient }[] = [
    { label: 'Erreur de dispensation', value: 'ERREUR_DISPENSATION' },
    { label: 'Produit défectueux', value: 'PRODUIT_DEFECTUEUX' },
    { label: 'Erreur de quantité', value: 'ERREUR_QUANTITE' },
    { label: 'Insatisfaction client', value: 'INSATISFACTION' },
    { label: 'Autre', value: 'AUTRE' },
  ];

  protected readonly modeReglementOptions: { label: string; value: ModeReglementRetour; icon: string }[] = [
    { label: 'Remboursement espèces', value: 'REMBOURSEMENT_ESPECES', icon: 'fa-solid fa-money-bill' },
    { label: 'Remboursement CB', value: 'REMBOURSEMENT_CB', icon: 'fa-solid fa-credit-card' },
    { label: 'Avoir client', value: 'AVOIR_CLIENT', icon: 'fa-solid fa-ticket' },
  ];

  protected readonly montantTotal = computed(() => this.selectedLines().reduce((s, l) => s + montantRetour(l), 0));
  protected readonly estRetournable = estRetournable;
  protected readonly montantRetour = montantRetour;

  protected readonly canSubmit = computed(() => {
    if (!this.currentSale() || !this.motif()) return false;
    if (!this.avecEchange() && !this.modeReglement()) return false;
    return this.selectedLines().some(l => estRetournable(l) && (l.quantiteRetour ?? 0) > 0);
  });

  /** Reçoit l'ISales sélectionnée depuis le contexte appelant. */
  set sale(sale: ISales) {
    const id = sale.saleId?.id;
    const saleDate = sale.saleId?.saleDate;
    if (!id || !saleDate) {
      this.saleError.set('Vente invalide : identifiant ou date manquant.');
      return;
    }
    this.saleLoading.set(true);
    this.saleError.set(null);
    this.currentSale.set(null);
    this.selectedLines.set([]);
    this.api
      .findSaleById(id, saleDate)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: enrichedSale => {
          this.saleLoading.set(false);
          this.currentSale.set(enrichedSale);
          this.selectedLines.set(
            enrichedSale.lines?.map(l => ({
              ...l,
              quantiteRetour: 0,
              emballageIntact: true,
              numLotLisible: true,
              datePeremptionValide: true,
            })) ?? [],
          );
        },
        error: () => {
          this.saleLoading.set(false);
          this.saleError.set(`Impossible de charger la vente (id=${id}).`);
        },
      });
  }

  protected updateQty(salesLineId: number | undefined, qty: number): void {
    this.selectedLines.update(lines =>
      lines.map(l => (l.salesLineId === salesLineId ? { ...l, quantiteRetour: Math.min(Number(qty), l.quantitySold ?? 0) } : l)),
    );
  }

  /** Une ligne en promotion se retourne en entier ; un pack, avec tous ses articles. */
  protected retournerEnEntier(line: ISaleLineForRetour, oui: boolean): void {
    const concernee = (l: ISaleLineForRetour): boolean =>
      l.salesLineId === line.salesLineId || (line.pack === true && l.promotionId === line.promotionId);
    this.selectedLines.update(lines =>
      lines.map(l => (concernee(l) && estRetournable(l) ? { ...l, quantiteRetour: oui ? (l.quantitySold ?? 0) : 0 } : l)),
    );
  }

  protected updateLineState(
    salesLineId: number | undefined,
    field: 'emballageIntact' | 'numLotLisible' | 'datePeremptionValide',
    value: boolean,
  ): void {
    this.selectedLines.update(lines => lines.map(l => (l.salesLineId === salesLineId ? { ...l, [field]: value } : l)));
  }

  protected onAvecEchangeChange(val: boolean): void {
    this.avecEchange.set(val);
    if (val) this.modeReglement.set(null);
  }

  protected confirmerRetour(): void {
    const sale = this.currentSale();
    const motif = this.motif();
    const modeReglement: ModeReglementRetour = this.avecEchange() ? 'AVOIR_CLIENT' : this.modeReglement()!;
    if (!sale || !motif || !modeReglement) return;

    const lines = this.selectedLines()
      .filter(l => estRetournable(l) && (l.quantiteRetour ?? 0) > 0)
      .map(l => ({
        salesLineId: l.salesLineId!,
        salesLineDate: l.salesLineDate!,
        quantite: l.quantiteRetour!,
        emballageIntact: l.emballageIntact,
        numLotLisible: l.numLotLisible,
        datePeremptionValide: l.datePeremptionValide,
      }));

    if (lines.length === 0) return;

    const request: RetourClientRequest = {
      saleId: sale.saleId!,
      saleDate: sale.saleDate!,
      motif,
      modeReglement,
      avecEchange: this.avecEchange() || undefined,
      commentaire: this.commentaire() || undefined,
      lines,
    };

    this.submitLoading.set(true);
    this.submitError.set(null);
    this.api
      .validerRetour(request)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: result => {
          this.submitLoading.set(false);
          // Le récapitulatif s'affiche aussi pour un ÉCHANGE, et pas seulement quand une
          // ligne pose problème : c'est là que se lisent le montant de l'avoir et sa
          // référence. Sans lui, la fenêtre se refermait sans un mot sur le crédit qu'elle
          // venait de créer — et le pharmacien devait aller le chercher dans l'onglet des
          // avoirs pour savoir de combien il disposait.
          if (result.partiel || result.echangeContext) {
            this.retourResult.set(result);
          } else {
            this.activeModal.close(result);
          }
        },
        error: () => {
          this.submitLoading.set(false);
          this.submitError.set('Une erreur est survenue. Veuillez réessayer.');
        },
      });
  }

  protected fermerApresResultat(): void {
    this.activeModal.close(this.retourResult());
  }

  protected cancel(): void {
    this.activeModal.dismiss();
  }
}
