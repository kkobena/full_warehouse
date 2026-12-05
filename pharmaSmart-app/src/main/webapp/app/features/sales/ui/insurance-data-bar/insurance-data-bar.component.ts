import { PastilleAltDirective } from '../pastilles-alt/pastille-alt.directive';
import {
  Component,
  computed,
  ElementRef,
  inject,
  OnInit,
  output,
  Signal,
  signal,
  viewChild,
  viewChildren,
  WritableSignal,
  input,
  ChangeDetectionStrategy,
} from '@angular/core';
import { CustomerService } from '../../../../entities/customer/customer.service';
import { HttpResponse } from '@angular/common/http';
import { ICustomer } from '../../../../shared/model';
import { FormsModule } from '@angular/forms';
import { NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import { ButtonComponent, IconFieldComponent, KeyFilterDirective } from '../../../../shared/ui';
import { IClientTiersPayant } from '../../../../shared/model';
import { DatePipe } from '@angular/common';
import { IS_ISO_DATE_PAST } from '../../../../shared/util/warehouse-util';
import { OrdonnanceBoutonComponent } from '../ordonnance-bouton/ordonnance-bouton.component';
import { FicheClientPanelService } from '../../data-access/services/fiche-client-panel.service';
import { PlanificateurFocus } from '../../data-access/services/planificateur-focus.service';

@Component({
  selector: 'app-insurance-data-bar',
  imports: [
    PastilleAltDirective,
    OrdonnanceBoutonComponent,
    FormsModule,
    ButtonComponent,
    IconFieldComponent,
    KeyFilterDirective,
    NgbTooltip,
    DatePipe,
  ],
  templateUrl: './insurance-data-bar.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['./insurance-data-bar.component.scss'],
})
export class InsuranceDataBarComponent implements OnInit {
  searchInput = viewChild<ElementRef>('searchInput');

  // Inputs
  readonly customer = input<ICustomer | null>(null);
  readonly tiersPayants = input<IClientTiersPayant[]>([]);
  readonly saleType = input<string>('ASSURANCE');
  /** Au moins un produit au panier : la recherche client se range alors derrière « Changer d'assuré ». */
  readonly hasLines = input<boolean>(false);
  readonly ayantDroit = input<ICustomer | null>(null);
  /** Message du serveur quand le plafond de vente est atteint ; absent sinon. */
  readonly plafondMessage = input<string | null>(null);

  // Outputs
  readonly tiersPayantsChanged = output<IClientTiersPayant[]>();
  readonly customerSelected = output<ICustomer>();
  readonly openCustomerList = output<{ customers: ICustomer[]; searchTerm: string }>();
  readonly editCustomer = output();
  readonly addCustomer = output();
  readonly editAyantDroit = output();
  readonly loadAyantDroits = output();
  readonly assureBeneficiaire = output();
  readonly addComplementaire = output();
  readonly removeTiersPayant = output<IClientTiersPayant>();
  readonly focusProductSearch = output();

  protected readonly search = signal<string>('');
  /** Assuré pour lequel la recherche a été rouverte à la demande ; un autre assuré la referme d'elle-même. */
  private readonly rechercheRouverteId = signal<number | null>(null);
  protected readonly showSearch = computed(() => {
    const client = this.customer();
    return !client || !this.hasLines() || this.rechercheRouverteId() === (client.id ?? null);
  });
  /** Carte d'assuré dont la date de fin est passée : à signaler avant de servir. */
  protected readonly carteExpiree = IS_ISO_DATE_PAST;
  protected selectedTiersPayants: WritableSignal<IClientTiersPayant[]> = signal<IClientTiersPayant[]>([]);
  /** L'ayant droit de la vente est une autre personne que l'assuré (par défaut, l'assuré est son propre ayant droit). */
  protected readonly aUnAyantDroit = computed(() => {
    const ayantDroit = this.ayantDroit();
    return !!ayantDroit && ayantDroit.id !== this.customer()?.id;
  });
  protected divClass: Signal<string> = computed(() => this.getDivClassForCount(this.selectedTiersPayants().length));
  protected divCustomer: Signal<string> = computed(() => this.getDivCustomerClassForCount(this.selectedTiersPayants().length));
  private readonly customerService = inject(CustomerService);
  private readonly planificateurFocus = inject(PlanificateurFocus);
  private bonInputs = viewChildren<ElementRef>('tpInput');

  constructor() {
    // Pas d'effect - l'initialisation se fait dans ngOnInit comme l'original
  }

  ngOnInit(): void {
    // Initialisation une seule fois comme l'original (pas d'effect réactif)
    const tiersPayantsInput = this.tiersPayants();
    if (tiersPayantsInput && tiersPayantsInput.length > 0) {
      // Priorité aux tiers payants de la vente (input)
      this.selectedTiersPayants.set([...tiersPayantsInput]);
    } else {
      // Sinon, utiliser ceux du customer
      const customer = this.customer();
      if (customer) {
        this.handleCustomer(customer);
      }
    }
  }

  /**
   * Donne le focus à la recherche client, si elle est affichée (pas de client, ou recherche rouverte).
   * Rend `false` sinon : l'onglet le donne alors ailleurs. Le focus d'ouverture, autrefois posé ici
   * par un délai de 250 ms, est décidé par l'onglet (`focusInitial`, lot 10).
   */
  focaliserRechercheClient(): boolean {
    const champ = this.searchInput()?.nativeElement as HTMLInputElement | undefined;
    champ?.focus();
    return !!champ;
  }

  buildIClientTiersPayantFromInputs(): IClientTiersPayant[] {
    const tiersPayants = this.selectedTiersPayants();
    tiersPayants.forEach((tp, index) => {
      const inputEl = this.bonInputs().find(bonInput => bonInput.nativeElement.id === `bon-${tp.id}`);
      if (inputEl) {
        tp.numBon = inputEl.nativeElement.value;
      }
    });
    this.selectedTiersPayants.set(tiersPayants);
    this.tiersPayantsChanged.emit(this.selectedTiersPayants());
    return this.selectedTiersPayants();
  }

  reset(): void {
    this.selectedTiersPayants.set([]);
  }

  protected onAddComplementaire(): void {
    this.addComplementaire.emit();
  }

  protected onRemoveTiersPayant(tiersPayant: IClientTiersPayant): void {
    this.removeTiersPayant.emit(tiersPayant);
  }

  /**
   * Retire un tiers payant de l'état local (sans passer par le parent)
   * Utilisé quand la vente n'existe pas encore (currentSale undefined)
   */
  public removeTiersPayantLocally(tiersPayant: IClientTiersPayant): void {
    const current = this.selectedTiersPayants();
    const updated = current.filter(tp => tp.id !== tiersPayant.id);
    this.selectedTiersPayants.set(updated);
    this.tiersPayantsChanged.emit(updated);
  }

  /**
   * Retourne la liste actuelle des tiers payants sélectionnés
   */
  public getSelectedTiersPayants(): IClientTiersPayant[] {
    return this.selectedTiersPayants();
  }

  /**
   * Initialise les tiers payants à partir d'un customer (appelé par le parent)
   * Remplace l'ancien effect réactif pour éviter les problèmes de performance
   */
  public initializeFromCustomer(customer: ICustomer): void {
    if (customer) {
      this.handleCustomer(customer);
    }
  }

  /**
   * Met à jour les tiers payants localement (appelé par le parent)
   */
  public updateTiersPayants(tiersPayants: IClientTiersPayant[]): void {
    this.selectedTiersPayants.set([...tiersPayants]);
  }

  protected editAssuredCustomer(): void {
    this.editCustomer.emit();
  }

  protected addAssuredCustomer(): void {
    this.addCustomer.emit();
  }

  protected editAyantDroitClick(): void {
    this.editAyantDroit.emit();
  }

  protected loadAyantDoitsClick(): void {
    this.loadAyantDroits.emit();
  }

  protected assureBeneficiaireClick(): void {
    this.assureBeneficiaire.emit();
  }

  protected onBonEnter(tp: IClientTiersPayant): void {
    const tiersPayants = this.selectedTiersPayants();
    const currentIndex = tiersPayants.findIndex(item => item.id === tp.id);
    if (currentIndex < tiersPayants.length - 1) {
      // Focus sur le prochain champ de numéro de bon
      this.focusAndSelectBonInput(currentIndex + 1);
    } else {
      // C'est le dernier bon, focus sur la recherche produit
      this.focusProductSearch.emit();
    }
  }

  protected ouvrirRecherche(): void {
    this.rechercheRouverteId.set(this.customer()?.id ?? null);
    // Le champ n'existe qu'après le rendu qui suit le signal.
    this.planificateurFocus.planifier(() => this.focaliserRechercheClient());
  }

  protected fermerRecherche(): void {
    if (this.customer()) {
      this.rechercheRouverteId.set(null);
      this.focusProductSearch.emit();
    }
  }

  protected load(): void {
    if (!this.search()) {
      return;
    }

    this.queryAssuredCustomers();
  }

  private queryAssuredCustomers(): void {
    const currentSaleType = this.saleType();
    this.customerService
      .queryAssuredCustomer({
        search: this.search(),
        size: 5,
        typeTiersPayant: currentSaleType,
      })
      .subscribe({
        next: (res: HttpResponse<ICustomer[]>) => this.handleQueryResponse(res.body),
      });
  }

  private handleQueryResponse(assuredCustomers: ICustomer[] | null): void {
    if (!assuredCustomers?.length) {
      this.handleNoCustomersFound();
      return;
    }

    if (assuredCustomers.length === 1) {
      this.handleSingleCustomerFound(assuredCustomers[0]);
    } else {
      this.handleMultipleCustomersFound(assuredCustomers);
    }
  }

  private handleSingleCustomerFound(customer: ICustomer): void {
    this.customerSelected.emit(customer);
    this.setTiersPayants(customer);
    this.firstRefBonFocus();
    this.clearSearch();
  }

  private handleMultipleCustomersFound(customers: ICustomer[]): void {
    this.openCustomerList.emit({ customers, searchTerm: this.search() });
    this.clearSearch();
  }

  private handleNoCustomersFound(): void {
    this.addCustomer.emit();
    this.clearSearch();
  }

  private setTiersPayants(customer: ICustomer): void {
    const currentSaleType = this.saleType();
    if (currentSaleType === 'ASSURANCE') {
      this.selectedTiersPayants.set(customer.tiersPayants || []);
    } else if (currentSaleType === 'CARNET' && customer.tiersPayants?.length) {
      this.selectedTiersPayants.set([customer.tiersPayants[0]]);
    }
    this.tiersPayantsChanged.emit(this.selectedTiersPayants());
  }

  private clearSearch(): void {
    this.search.set('');
  }

  public focusFirstBon(): void {
    this.focusAndSelectBonInput(0);
  }

  public focusLastBon(): void {
    this.focusAndSelectBonInput(null);
  }

  private firstRefBonFocus(): void {
    this.focusAndSelectBonInput(0);
  }

  private focusAndSelectBonInput(index: number | null): void {
    // Après le rendu : les champs de bon naissent avec les tiers payants du client qu'on vient de poser.
    this.planificateurFocus.planifier(() => {
      const inputsArray = this.bonInputs();
      const input = (index !== null ? inputsArray[index] : inputsArray[inputsArray.length - 1])?.nativeElement as
        HTMLInputElement | undefined;
      input?.focus();
      input?.select();
    });
  }

  private getDivClassForCount(count: number): string {
    if (count === 2) return 'card-wrapper tp-card-wrapper tp-count-2';
    if (count > 2) return 'card-wrapper tp-card-wrapper tp-count-many';
    return 'card-wrapper tp-card-wrapper tp-count-1';
  }

  private getDivCustomerClassForCount(count: number): string {
    return count >= 2
      ? 'card-wrapper customer-card-wrapper customer-with-multiple-tp'
      : 'card-wrapper customer-card-wrapper customer-with-single-tp';
  }

  private handleCustomer(customer: ICustomer): void {
    if (!customer) {
      return;
    }

    const saleType = this.saleType();
    this.setTiersPayantsForSaleType(customer, saleType);
  }

  private setTiersPayantsForSaleType(customer: ICustomer, saleType: string): void {
    if (saleType === 'ASSURANCE') {
      this.selectedTiersPayants.set(customer.tiersPayants || []);
    } else if (saleType === 'CARNET' && customer.tiersPayants?.length) {
      this.selectedTiersPayants.set([customer.tiersPayants[0]]);
    }
    this.tiersPayantsChanged.emit(this.selectedTiersPayants());
  }

  private readonly ficheClient = inject(FicheClientPanelService);

  protected voirFiche(): void {
    this.ficheClient.ouvrir(this.customer()?.id);
  }
}
