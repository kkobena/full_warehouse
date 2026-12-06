import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { HttpHeaders } from '@angular/common/http';
import { NgbModal, NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import {
  AppSplitButtonItem,
  AppTableLazyLoadEvent,
  BulkActionBarComponent,
  ButtonComponent,
  CardComponent,
  HintComponent,
  IconFieldComponent,
  SelectComponent,
  SelectSearchComponent,
  SplitButtonComponent,
  ToolbarComponent,
} from 'app/shared/ui';
import { AbilityService } from 'app/core/auth/ability.service';
import { IProduit } from 'app/shared/model/produit.model';
import { IFamilleProduit } from 'app/shared/model/famille-produit.model';
import { IRayon } from 'app/shared/model/rayon.model';
import { FamilleProduitService } from 'app/entities/famille-produit/famille-produit.service';
import { RayonService } from 'app/entities/rayon/rayon.service';
import { NgbConfirmDialogService } from 'app/shared/dialog/ngb-confirm-dialog/ngb-confirm-dialog.directive';
import { ProductsApiService } from '../../data-access/services/products-api.service';
import { ProduitListComponent, ProduitMenuAction } from '../../ui/produit-list/produit-list.component';
import { ProduitDetailPanelComponent } from '../../ui/produit-detail-panel/produit-detail-panel.component';
import { ImportProduitModalComponent } from '../../../../entities/produit/import-produit-modal/import-produit-modal.component';
import { IResponseDto } from '../../../../shared/util/response-dto';
import { showCommonModal } from '../../../../shared/dialog/show-common-modal';
import { ImportProduitReponseModalComponent } from '../../../../entities/produit/import-produit-reponse-modal/import-produit-reponse-modal.component';
import { CommandeRapideModalComponent } from '../../ui/commande-rapide-modal/commande-rapide-modal.component';
import { ProduitGeneriquesModalComponent } from '../../ui/generiques-modal/produit-generiques-modal.component';
import { ProduitEtiquetteModalComponent } from '../../ui/etiquette-modal/produit-etiquette-modal.component';
import { ProduitDetailFormModalComponent } from '../../ui/detail-form-modal/produit-detail-form-modal.component';
import { ProduitDeconditionModalComponent } from '../../ui/decondition-modal/produit-decondition-modal.component';
import { NotificationService } from 'app/shared/services/notification.service';
import { ProduitsFavorisApiService } from '../../data-access/services/produits-favoris-api.service';
import { PromotionsEnVigueurService } from '../../../promotion/data-access/services/promotions-en-vigueur.service';
import { FavorisComptoirModalComponent } from '../../ui/favoris-comptoir-modal/favoris-comptoir-modal.component';
import { ErrorService } from 'app/shared/error.service';
import { ListPrixReferenceComponent } from '../../ui/prix-reference/list-prix-reference/list-prix-reference.component';
import { LotSaisieProduitModalComponent } from '../../ui/lot-saisie-produit-modal/lot-saisie-produit-modal.component';
import { RayonAssignFormComponent, RayonAssignResult } from '../../../rayon/ui/rayon-assign-form/rayon-assign-form.component';
import { RayonProduitApiService } from '../../../rayon/data-access/services/rayon-produit-api.service';
import { ProduitMergeModalComponent } from '../../ui/produit-merge-modal/produit-merge-modal.component';
import { IProduitMergeResult } from '../../models/produit-merge.model';
import { IDci } from '../../../dci/models/dci.model';
import { DciService } from '../../../../entities/dci/dci.service';
import { DciAssignationModalComponent } from '../../ui/dci-assignation-modal/dci-assignation-modal.component';

@Component({
  selector: 'app-produit-home',
  templateUrl: './produit-home.component.html',
  styleUrls: ['./produit-home.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BulkActionBarComponent,
    CardComponent,
    CommonModule,
    RouterModule,
    FormsModule,
    ButtonComponent,
    SelectComponent,
    SelectSearchComponent,
    SplitButtonComponent,
    ToolbarComponent,
    HintComponent,
    IconFieldComponent,
    NgbTooltip,
    ProduitListComponent,
    ProduitDetailPanelComponent,
  ],
})
export class ProduitHomeComponent implements OnInit {
  protected produits = signal<IProduit[]>([]);
  protected totalItems = signal(0);
  protected loading = signal(false);
  protected selectedProduit = signal<IProduit | null>(null);
  protected panelOpen = computed(() => this.selectedProduit() !== null);
  protected selectedProduits = signal<IProduit[]>([]);
  protected hasSelection = computed(() => this.selectedProduits().length > 0);
  protected clearSelectionTrigger = signal(0);

  protected familles = signal<IFamilleProduit[]>([]);
  protected rayons = signal<IRayon[]>([]);
  protected filterOptions: { label: string; value: string }[] = [
    { label: 'Produits actifs', value: 'ENABLE' },
    { label: 'Produits désactivés', value: 'DISABLE' },
    { label: 'Déconditionnables', value: 'DECONDITIONNABLE' },
    { label: 'Déconditionnés', value: 'DECONDITIONNE' },
    { label: 'Tous', value: 'ALL' },
  ];

  protected readonly search = signal('');
  protected readonly selectedFilter = signal('ENABLE');
  protected selectedFamilleId: number | null = null;
  protected selectedRayonId: number | null = null;
  /** Substance active retenue au filtre — objet et non identifiant : le champ affiche son libellé. */
  protected readonly selectedDci = signal<IDci | null>(null);
  protected readonly dcis = signal<IDci[]>([]);
  protected readonly page = signal(0);
  protected readonly rows = signal(15);
  protected readonly sortField = signal('libelle');
  protected readonly sortOrder = signal(1);
  protected importMenuItems: AppSplitButtonItem[] = [
    {
      label: 'Nouvelle installation',
      icon: 'fa-solid fa-file-excel',
      command: () => this.onImport('NOUVELLE_INSTALLATION'),
    },
    { label: 'Basculement', icon: 'fa-solid fa-filter', command: () => this.onImport('BASCULEMENT') },
    {
      label: 'Basculement prestige',
      icon: 'fa-solid fa-file',
      command: () => this.onImport('BASCULEMENT_PRESTIGE'),
    },
  ];
  /** ID du produit à mettre en évidence après création/modification */
  private pendingHighlightId: number | null = null;
  private readonly api = inject(ProductsApiService);
  private readonly dciService = inject(DciService);
  private readonly familleService = inject(FamilleProduitService);
  private readonly rayonService = inject(RayonService);
  private readonly router = inject(Router);
  private readonly modalService = inject(NgbModal);
  private readonly confirmDialog = inject(NgbConfirmDialogService);
  private readonly notificationService = inject(NotificationService);
  private readonly errorService = inject(ErrorService);
  private readonly ability = inject(AbilityService);
  protected readonly canCreate = this.ability.canSignal('create', 'catalogue');
  protected readonly canEdit = this.ability.canSignal('edit', 'catalogue');
  protected readonly canDelete = this.ability.canSignal('delete', 'catalogue');
  protected readonly canMergeProduits = this.ability.canSignal('execute', 'pr-fusion-produit');
  private readonly rayonProduitApi = inject(RayonProduitApiService);
  private readonly favorisApi = inject(ProduitsFavorisApiService);
  /** Identifiants des produits épinglés à la grille du comptoir (menu d'une ligne : ajouter ou retirer). */
  protected readonly favorisIds = signal<ReadonlySet<number>>(new Set<number>());
  private readonly promotionsEnVigueur = inject(PromotionsEnVigueurService);
  protected readonly promotions = this.promotionsEnVigueur.parProduit;

  ngOnInit(): void {
    this.loadReferentiels();
    this.loadFavoris();
    this.promotionsEnVigueur.charger();

    // Récupérer l'état de navigation (produit créé/modifié)
    const navState = history.state as { highlightId?: number; highlightCip?: string };
    if (navState?.highlightId && navState?.highlightCip) {
      this.pendingHighlightId = navState.highlightId;
      // Forcer la recherche sur le codeCip unique → produit toujours en page 0
      this.search.set(navState.highlightCip);
      this.selectedFilter.set('ALL'); // Inclure produits actifs et inactifs
    }

    this.loadPage();
  }

  protected onLazyLoad(event: AppTableLazyLoadEvent): void {
    this.page.set(Math.floor((event.first ?? 0) / (event.rows ?? this.rows())));
    this.rows.set(event.rows ?? this.rows());
    if (event.sortField) {
      this.sortField.set(Array.isArray(event.sortField) ? event.sortField[0] : event.sortField);
      this.sortOrder.set(event.sortOrder ?? 1);
    }
    this.loadPage();
  }

  protected onSearch(): void {
    this.page.set(0);
    this.loadPage();
  }

  protected onFilterChange(): void {
    this.page.set(0);
    this.loadPage();
  }

  protected onProduitSelected(produit: IProduit): void {
    this.selectedProduit.set(produit);
  }

  protected onClosePanel(): void {
    this.selectedProduit.set(null);
  }

  protected onEditRequested(produit: IProduit): void {
    if (!this.assertModifiable(produit)) {
      return;
    }
    if (produit.typeProduit === 'DETAIL') {
      const ref = this.modalService.open(ProduitDetailFormModalComponent, {
        size: 'lg',
        centered: true,
        backdrop: 'static',
      });

      const decon = ref.componentInstance as ProduitDetailFormModalComponent;
      decon.entity = produit;
      decon.produit = produit.parent;
      ref.closed.subscribe(() => this.refreshProduit(produit.id!));
    } else {
      this.router.navigate(['/produits', produit.id, 'edit']);
    }
  }

  protected onDeleteRequested(produit: IProduit): void {
    this.confirmDialog.onConfirm(
      () => this.deleteProduit(produit),
      'Suppression',
      `Voulez-vous supprimer le produit "${produit.libelle}" ?`,
    );
  }

  protected onNewProduit(): void {
    this.router.navigate(['/produits/new']);
  }

  protected onSelectionChanged(produits: IProduit[]): void {
    this.selectedProduits.set(produits);
  }

  protected onBulkDisable(): void {
    const list = this.selectedProduits();
    const count = list.length;
    this.confirmDialog.onConfirm(
      () => this.executeBulk(list, 'DISABLE'),
      'Mettre en veille',
      `Mettre en veille ${count} produit(s) sélectionné(s) ?`,
    );
  }

  protected onBulkEnable(): void {
    const list = this.selectedProduits();
    const count = list.length;
    this.confirmDialog.onConfirm(() => this.executeBulk(list, 'ENABLE'), 'Réactiver', `Réactiver ${count} produit(s) sélectionné(s) ?`);
  }

  protected onClearSelection(): void {
    this.selectedProduits.set([]);
    this.clearSelectionTrigger.update(v => v + 1);
  }

  protected onBulkMerge(): void {
    const list = this.selectedProduits();
    if (list.length < 2) {
      return;
    }
    const count = list.length;
    this.confirmDialog.onConfirm(
      () => this.openMergeModal(list),
      'Fusionner les produits',
      `Fusionner ${count} produit(s) sélectionné(s) ? Cette action est irréversible : les produits en doublon seront archivés au profit du produit cible choisi.`,
    );
  }

  protected onMenuAction(event: { action: ProduitMenuAction; produit: IProduit }): void {
    const { action, produit } = event;
    switch (action) {
      case 'view':
        this.selectedProduit.set(produit);
        break;
      case 'commander':
        this.openCommandeRapide(produit);
        break;
      case 'generiques':
        this.openGeneriques(produit);
        break;
      case 'print-label':
        this.openEtiquette(produit);
        break;
      case 'add-detail':
        this.openDetailForm(produit);
        break;
      case 'decondition':
        this.openDecondition(produit);
        break;
      case 'suspend':
        this.confirmDialog.onConfirm(
          () => this.changeStatus(produit, 'DISABLE'),
          'Mettre en veille',
          `Mettre en veille "${produit.libelle}" ? Le produit sera masqué des ventes et des commandes.`,
        );
        break;
      case 'activate':
        this.confirmDialog.onConfirm(() => this.changeStatus(produit, 'ENABLE'), 'Réactiver', `Réactiver "${produit.libelle}" ?`);
        break;
      case 'archive':
        this.confirmDialog.onConfirm(
          () => this.changeStatus(produit, 'DISABLE'),
          'Archiver',
          `Archiver "${produit.libelle}" ? Cette action désactivera le produit.`,
        );
        break;
      case 'prix-reference':
        this.openPrixReference(produit);
        break;
      case 'saisir-lots':
        this.openSaisirLot(produit);
        break;
      case 'clone-rayon':
        this.openClonerRayon(produit);
        break;
    }
  }

  /**
   * Affecte une DCI à toute la sélection.
   *
   * <p>Pas de confirmation préalable : la modal en est déjà une — elle rappelle le nombre de
   * produits concernés et ne fait rien tant qu'aucune substance n'est choisie. Et
   * l'opération se défait en réaffectant, contrairement à la fusion.
   */
  protected onBulkDci(): void {
    const list = this.selectedProduits();
    if (!list.length) {
      return;
    }
    const ref = this.modalService.open(DciAssignationModalComponent, {
      size: 'lg',
      centered: true,
      backdrop: 'static',
    });
    (ref.componentInstance as DciAssignationModalComponent).produits = list;
    ref.closed.subscribe((resultat: { dci: { libelle?: string }; nombre: number }) => {
      this.notificationService.success(`${resultat.nombre} produit(s) rattaché(s) à « ${resultat.dci.libelle} ».`, 'DCI affectée');
      this.onClearSelection();
      this.loadPage();
    });
  }

  protected chercherDci(terme: string): void {
    this.dciService.queryUnpaged({ search: terme }).subscribe({
      next: res => this.dcis.set((res.body ?? []) as IDci[]),
    });
  }

  protected onDciChange(dci: IDci | null): void {
    this.selectedDci.set(dci);
    this.onFilterChange();
  }

  private openMergeModal(list: IProduit[]): void {
    const ref = this.modalService.open(ProduitMergeModalComponent, {
      size: 'xl',
      centered: true,
      backdrop: 'static',
    });
    (ref.componentInstance as ProduitMergeModalComponent).produits = list;
    ref.closed.subscribe((result: IProduitMergeResult) => {
      this.notificationService.success(`${result.mergedSourceIds?.length ?? 0} produit(s) fusionné(s) avec succès.`, 'Fusion terminée');
      if (result.stockConflicts?.length) {
        this.notificationService.warning(
          `Ajustement de stock manuel nécessaire sur ${result.stockConflicts.length} emplacement(s) : la quantité des produits fusionnés n'a pas été reportée automatiquement.`,
          'Action requise',
        );
      }
      this.onClearSelection();
      this.loadPage();
    });
  }

  /**
   * Applique le changement d'état à toute la sélection.
   *
   * Le décompte porte sur les réponses REÇUES, succès et échecs confondus : n'attendre que
   * les succès laissait la sélection en place et la barre d'actions ouverte dès qu'un seul
   * appel échouait — sans le moindre message, l'utilisateur croyait le traitement en cours.
   * Les échecs sont désormais dits, et nommés.
   */
  private executeBulk(list: IProduit[], status: 'ENABLE' | 'DISABLE'): void {
    let repondus = 0;
    const echecs: string[] = [];
    const termine = (): void => {
      if (repondus < list.length) {
        return;
      }
      this.selectedProduits.set([]);
      this.clearSelectionTrigger.update(v => v + 1);
      if (echecs.length) {
        this.notificationService.error(
          `${echecs.length} produit(s) n'ont pas changé d'état : ${echecs.join(', ')}.`,
          'Traitement incomplet',
        );
      }
    };

    for (const produit of list) {
      this.api.patchStatus(produit.id!, status).subscribe({
        next: () => {
          repondus++;
          this.produits.update(all => all.map(p => (p.id === produit.id ? { ...p, status } : p)));
          termine();
        },
        error() {
          repondus++;
          echecs.push(produit.libelle ?? `#${produit.id}`);
          termine();
        },
      });
    }
  }

  /**
   * Un produit désactivé (DISABLE) ne doit plus être modifiable : édition, tarifs, lots,
   * emplacement, détail/déconditionnement. Seules la réactivation/mise en veille et la
   * suppression restent possibles.
   */
  private assertModifiable(produit: IProduit): boolean {
    if (produit.status === 'DISABLE') {
      this.notificationService.warning(`"${produit.libelle}" est désactivé : réactivez-le avant de le modifier.`, 'Produit désactivé');
      return false;
    }
    return true;
  }

  private openClonerRayon(produit: IProduit): void {
    if (!this.assertModifiable(produit)) {
      return;
    }
    this.api.getById(produit.id!).subscribe(full => {
      const occupiedStorageIds = (full.rayonProduits ?? []).map(rp => rp.storageId).filter((id): id is number => id != null);

      const ref = this.modalService.open(RayonAssignFormComponent, {
        size: 'lg',
        centered: true,
        backdrop: 'static',
      });
      const inst = ref.componentInstance as RayonAssignFormComponent;
      inst.produit = full;
      inst.mode = 'add-storage';
      inst.title = `Affecter "${full.libelle}" à un autre stockage`;
      inst.occupiedRealStorageIds = occupiedStorageIds;

      ref.closed.subscribe((result: RayonAssignResult) => {
        this.rayonProduitApi
          .assign({
            produitId: result.produitId,
            rayonId: result.rayonId,
          })
          .subscribe({
            next: () => this.notificationService.success('Affecté au nouveau stockage'),
            error: () => this.notificationService.error("Erreur lors de l'affectation"),
          });
      });
    });
  }

  private changeStatus(produit: IProduit, status: 'ENABLE' | 'DISABLE'): void {
    this.api.patchStatus(produit.id!, status).subscribe({
      next: () => {
        // Mise à jour locale immédiate sans rechargement complet
        this.produits.update(list => list.map(p => (p.id === produit.id ? { ...p, status } : p)));
        if (this.selectedProduit()?.id === produit.id) {
          this.selectedProduit.update(p => (p ? { ...p, status } : null));
        }
      },
    });
  }

  /**
   * Numero de la derniere liste demandee.
   *
   * Deux chargements peuvent etre en vol — celui de l'ouverture de l'ecran et celui d'une
   * recherche lancee aussitot — et rien n'ordonne les reponses : la plus lente ecrasait la plus
   * recente. On lisait alors le catalogue entier en croyant voir le resultat de sa recherche, et
   * le menu d'actions frappait la ligne d'une AUTRE liste : « Mettre en veille » a ainsi
   * desactive un article que personne n'avait cherche.
   */
  private dernierChargement = 0;

  private loadPage(): void {
    this.loading.set(true);
    const numeroDuChargement = ++this.dernierChargement;
    const req: any = {
      page: this.page(),
      size: this.rows(),
      search: this.search() || '',
      sort: [`${this.sortField()},${this.sortOrder() === 1 ? 'asc' : 'desc'}`],
    };

    if (this.selectedFilter() === 'DECONDITIONNABLE') {
      req.deconditionnable = true;
      req.status = 'ENABLE';
    } else if (this.selectedFilter() === 'DECONDITIONNE') {
      req.deconditionne = true;
      req.status = 'ENABLE';
    } else if (this.selectedFilter() !== 'ALL') {
      req.status = this.selectedFilter();
    }

    if (this.selectedFamilleId) {
      req.familleId = this.selectedFamilleId;
    }
    if (this.selectedRayonId) {
      req.rayonId = this.selectedRayonId;
    }
    if (this.selectedDci()?.id) {
      req.dciId = this.selectedDci()!.id;
    }

    this.api.query(req).subscribe({
      next: res => {
        // Une reponse depassee ne doit rien afficher : elle decrit une autre demande.
        if (numeroDuChargement !== this.dernierChargement) {
          return;
        }
        this.onSuccess(res.body ?? [], res.headers);
      },
      error: () => {
        if (numeroDuChargement === this.dernierChargement) {
          this.loading.set(false);
        }
      },
    });
  }

  private onSuccess(data: IProduit[], headers: HttpHeaders): void {
    this.totalItems.set(Number(headers.get('X-Total-Count') ?? 0));
    this.produits.set(data);
    this.loading.set(false);
    this.selectedProduits.set([]);
    this.clearSelectionTrigger.update(v => v + 1);

    // Highlight automatique du produit créé ou modifié
    if (this.pendingHighlightId !== null) {
      const found = data.find(p => p.id === this.pendingHighlightId) ?? null;
      if (found) {
        this.selectedProduit.set(found);
      }
      this.pendingHighlightId = null;
    }
  }

  private deleteProduit(produit: IProduit): void {
    this.api.delete(produit.id!).subscribe({
      next: () => {
        this.notificationService.success(`"${produit.libelle}" a été supprimé.`, 'Suppression');
        if (this.selectedProduit()?.id === produit.id) {
          this.selectedProduit.set(null);
        }
        this.loadPage();
      },
      error: err => {
        this.notificationService.error(this.errorService.getErrorMessage(err), 'Erreur');
      },
    });
  }

  private loadReferentiels(): void {
    this.familleService.query({ search: '' }).subscribe({
      next: res => this.familles.set(res.body ?? []),
    });
    this.rayonService.query({ search: '', page: 0, size: 9999 }).subscribe({
      next: res => this.rayons.set(res.body ?? []),
    });
  }

  private openGeneriques(produit: IProduit): void {
    const ref = this.modalService.open(ProduitGeneriquesModalComponent, {
      size: 'lg',
      centered: true,
    });
    ref.componentInstance.produit = produit;
  }

  /** Gestion de la grille du comptoir ; à la fermeture, on relit les épingles pour que le menu des lignes soit juste. */
  protected openFavoris(): void {
    const ref = this.modalService.open(FavorisComptoirModalComponent, { size: 'xl', centered: true, scrollable: true });
    ref.result.then(
      () => this.loadFavoris(),
      () => this.loadFavoris(),
    );
  }

  private loadFavoris(): void {
    this.favorisApi.lister().subscribe({
      next: favoris => this.favorisIds.set(new Set(favoris.map(f => f.id))),
      // Le menu proposera « Ajouter » partout : sans la liste, on ne sait pas ce qui l'est déjà.
      error: () => this.favorisIds.set(new Set<number>()),
    });
  }

  /**
   * Case « Favori » d'une ligne. La case change tout de suite (l'ensemble des épinglés est mis à jour avant l'appel), et
   * revient en arrière avec un message si le serveur refuse : c'est la valeur liée qui la fait repartir.
   */
  protected onFavoriChanged(event: { produit: IProduit; favori: boolean }): void {
    const { produit, favori } = event;
    if (produit.id == null) {
      return;
    }
    const id = produit.id;
    this.favorisIds.set(this.avecFavori(id, favori));
    const appel = favori ? this.favorisApi.ajouter(id) : this.favorisApi.retirer(id);
    appel.subscribe({
      error: err => {
        this.favorisIds.set(this.avecFavori(id, !favori));
        this.notificationService.error(this.errorService.getErrorMessage(err), 'Favoris du comptoir');
      },
    });
  }

  private avecFavori(id: number, favori: boolean): ReadonlySet<number> {
    const suivants = new Set(this.favorisIds());
    if (favori) {
      suivants.add(id);
    } else {
      suivants.delete(id);
    }
    return suivants;
  }

  private openEtiquette(produit: IProduit): void {
    const ref = this.modalService.open(ProduitEtiquetteModalComponent, {
      size: 'lg',
      centered: true,
    });
    ref.componentInstance.produit = produit;
  }

  private openCommandeRapide(produit: IProduit): void {
    const ref = this.modalService.open(CommandeRapideModalComponent, {
      size: 'lg',
      centered: true,
    });
    ref.componentInstance.produit = produit;
  }

  private openDetailForm(produit: IProduit): void {
    if (!this.assertModifiable(produit)) {
      return;
    }
    this.api.getById(produit.id!).subscribe(full => {
      const ref = this.modalService.open(ProduitDetailFormModalComponent, {
        size: 'lg',
        centered: true,
        backdrop: 'static',
      });
      const inst = ref.componentInstance as ProduitDetailFormModalComponent;
      inst.produit = full;
      if (full.produits?.length) {
        inst.entity = full.produits[0];
      }
      ref.closed.subscribe(() => this.refreshProduit(produit.id!));
    });
  }

  private openPrixReference(produit: IProduit): void {
    if (!this.assertModifiable(produit)) {
      return;
    }
    const ref = this.modalService.open(ListPrixReferenceComponent, {
      size: 'xl',
      centered: true,
      backdrop: 'static',
    });
    const inst = ref.componentInstance as ListPrixReferenceComponent;
    inst.produit = produit;
    inst.isFromProduit = true;
  }

  private openSaisirLot(produit: IProduit): void {
    if (!this.assertModifiable(produit)) {
      return;
    }
    const ref = this.modalService.open(LotSaisieProduitModalComponent, {
      size: 'xl',
      centered: true,
      backdrop: 'static',
    });
    (ref.componentInstance as LotSaisieProduitModalComponent).produit = produit;
    ref.closed.subscribe(reason => {
      if (reason === 'saved') {
        this.refreshProduit(produit.id!);
      }
    });
  }

  private openDecondition(produit: IProduit): void {
    if (!this.assertModifiable(produit)) {
      return;
    }
    this.api.getById(produit.id!).subscribe(full => {
      if (!full.produits?.length) {
        this.notificationService.warning("Le produit n'a pas de détail configuré. Configurez-le d'abord.", 'Déconditionnement impossible');
        return;
      }
      const ref = this.modalService.open(ProduitDeconditionModalComponent, {
        size: 'lg',
        centered: true,
        backdrop: 'static',
      });
      (ref.componentInstance as ProduitDeconditionModalComponent).produit = full;
      ref.closed.subscribe(() => this.refreshProduit(produit.id!));
    });
  }

  /**
   * Rafraîchit le produit dans la liste et dans le panneau de détail
   * sans recharger toute la page, en préservant l'onglet actif.
   */
  private refreshProduit(id: number): void {
    this.api.getById(id).subscribe(fresh => {
      // Mise à jour en place dans la liste
      this.produits.update(list => list.map(p => (p.id === id ? { ...fresh } : p)));
      // Mise à jour du produit sélectionné (même id → le panel ne réinitialise pas l'onglet actif)
      if (this.selectedProduit()?.id === id) {
        this.selectedProduit.set({ ...fresh });
      }
    });
  }

  private onImport(type: string): void {
    const modalRef = this.modalService.open(ImportProduitModalComponent, {
      backdrop: 'static',
      size: 'lg',
      centered: true,
    });
    modalRef.componentInstance.type = type;
    modalRef.closed.subscribe(reason => {
      if (reason) {
        this.showResponse(reason);
        this.loadPage();
      }
    });
  }

  private showResponse(responsedto: IResponseDto): void {
    showCommonModal(this.modalService, ImportProduitReponseModalComponent, { responsedto }, () => {}, 'lg');
  }
}
