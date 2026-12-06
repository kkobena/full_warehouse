import { ExportButtonComponent } from '../../../../../../shared/ui/export-button/export-button.component';
import { ChangeDetectionStrategy, Component, computed, effect, ElementRef, input, output, signal, viewChild } from '@angular/core';
import { CommonModule, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import { ButtonComponent, CardComponent } from 'app/shared/ui';
import {
  AllCommunityModule,
  CellClickedEvent,
  CellValueChangedEvent,
  ClientSideRowModelModule,
  ColDef,
  GridApi,
  GridReadyEvent,
  ModuleRegistry,
  RowSelectionOptions,
  SizeColumnsToFitGridStrategy,
  themeAlpine,
} from 'ag-grid-community';
import { AgGridAngular } from 'ag-grid-angular';
import { IClientsEnAttente } from 'app/shared/model/produit-du.model';
import { SuggestionProduitActionsComponent } from './suggestion-produit-actions.component';
import { FournisseurSuggestionSummary, SuggestionLigneEnrichie } from '../../data-access/suggestion-enrichie.model';
import { CommandeProductSearchComponent } from '../../../../ui/commande-product-search/commande-product-search.component';
import { ProduitSearch } from 'app/shared/model';

import { formatNumber } from 'app/shared/utils/format-utils';
import { DeviseDirective, DevisePipe } from 'app/shared/utils/devise';
import { AG_GRID_LOCALE_FR } from '../../../../../../shared/ui/ag-grid/ag-grid-locale.fr';

ModuleRegistry.registerModules([AllCommunityModule, ClientSideRowModelModule]);

@Component({
  selector: 'app-suggestion-produit-panel',
  templateUrl: './suggestion-produit-panel.component.html',
  styleUrls: ['./suggestion-produit-panel.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ExportButtonComponent,
    DeviseDirective,
    CommonModule,
    FormsModule,
    ButtonComponent,
    NgbTooltip,
    AgGridAngular,
    DecimalPipe,
    CommandeProductSearchComponent,
    DevisePipe,
  ],
})
export class SuggestionProduitPanelComponent {
  /** Libellés des 12 mois en français, indexés sur `Date.getMonth()` (0 = JANVIER). */
  private static readonly MOIS_LABELS = [
    'JANVIER',
    'FEVRIER',
    'MARS',
    'AVRIL',
    'MAI',
    'JUIN',
    'JUILLET',
    'AOUT',
    'SEPTEMBRE',
    'OCTOBRE',
    'NOVEMBRE',
    'DECEMBRE',
  ];
  // ─── Inputs ─────────────────────────────────────────────────────────────────
  fournisseur = input<FournisseurSuggestionSummary | null>(null);
  lignes = input<SuggestionLigneEnrichie[]>([]);
  loading = input(false);
  showPage = input(false);
  total = input(0);
  page = input(0);
  rows = input(0);
  exportingPdf = input(false);
  exportingCsv = input(false);
  /** Clients en attente, par identifiant de produit. Chargé par le parent. */
  clientsEnAttente = input<Record<number, IClientsEnAttente>>({});
  // ─── Outputs ─────────────────────────────────────────────────────────────────
  commander = output();
  commanderSelection = output();
  /** Émet les lignes visibles après filtrage urgence — pour "Commander les filtrés". */
  commanderFiltre = output<SuggestionLigneEnrichie[]>();
  quantiteChanged = output<{ ligne: SuggestionLigneEnrichie; qte: number }>();
  selectionChanged = output<SuggestionLigneEnrichie[]>();
  resetQte = output<SuggestionLigneEnrichie>();
  sanitizeRequest = output();
  filterChange = output<{ search: string; urgence: string }>();
  pageChange = output<{ page: number; rows: number }>();
  validerRequest = output();
  rejeterRequest = output();
  comparerRequest = output<SuggestionLigneEnrichie>();
  exportPdfRequest = output();
  exportCsvRequest = output();
  dispoRequest = output();
  ligneSupprimer = output<SuggestionLigneEnrichie>();
  lignesSupprimer = output<SuggestionLigneEnrichie[]>();
  ajouterProduit = output<{ produitId: number; fournisseurProduitId: number; quantite: number }>();
  readonly rowSelection: RowSelectionOptions = {
    mode: 'multiRow',
    checkboxes: true,
    headerCheckbox: true,
    enableClickSelection: false,
  };
  readonly defaultColDef: ColDef = {
    resizable: true,
    suppressMovable: false,
    filter: false,
  };
  // ─── Local UI state ──────────────────────────────────────────────────────────
  readonly searchText = signal('');
  readonly urgenceFilter = signal<string>('TOUS');
  readonly selectedLignes = signal<SuggestionLigneEnrichie[]>([]);
  readonly produitEnCours = signal<ProduitSearch | null>(null);
  // ─── Computed ────────────────────────────────────────────────────────────────
  readonly lignesSelectionnees = computed(() => this.selectedLignes());
  readonly montantSelection = computed(() => this.selectedLignes().reduce((s, l) => s + l.quantite * l.prixAchat, 0));
  // `rows` vaut 0 par défaut : sans la garde, la division donnerait Infinity.
  readonly totalPages = computed(() => {
    const rows = this.rows();
    return rows > 0 ? Math.max(1, Math.ceil(this.total() / rows)) : 1;
  });
  readonly rowClassRules = {
    'ag-row-urgent': (params: any) => params.data?.niveauUrgence === 'URGENT',
    'ag-row-normal': (params: any) => params.data?.niveauUrgence === 'NORMAL',
  };
  /** Libellés français d'AG Grid — voir shared/ui/ag-grid. */
  protected readonly localeFr = AG_GRID_LOCALE_FR;
  // ─── AG Grid ─────────────────────────────────────────────────────────────────
  protected readonly theme = themeAlpine;
  protected readonly autoSizeStrategy: SizeColumnsToFitGridStrategy = { type: 'fitGridWidth' };
  protected readonly gridContext: {
    componentParent: SuggestionProduitPanelComponent;
  } = { componentParent: this };
  protected readonly quantiteSaisie = signal(1);
  // ─── ViewChild refs ──────────────────────────────────────────────────────────
  private readonly searchComp = viewChild<CommandeProductSearchComponent>('produitSearch');
  private readonly quantityBoxRef = viewChild<ElementRef>('quantityBox');
  private gridApi: GridApi | null = null;
  /** Clés des 3 derniers mois (hors mois courant) en ordre chronologique — construites à l'init. */
  private readonly currentMoisKeys: readonly string[] = SuggestionProduitPanelComponent.buildLast3MoisKeys();
  // ── Colonnes statiques (gauche) ───────────────────────────────────────────
  private readonly baseColumnDefs: ColDef<SuggestionLigneEnrichie>[] = [
    {
      field: 'codeCip',
      headerName: 'CIP',
      width: 110,
      sortable: true,
      cellStyle: { fontFamily: 'monospace', fontSize: '12px' },
    },
    {
      field: 'libelle',
      flex: 2,
      minWidth: 160,
      headerName: 'Produit',
      sortable: true,
      // Le dû client n'entrait pas dans la décision de commander, faute d'être affiché au
      // moment où elle se prend. Il se montre ici ; il ne change aucune quantité tout seul.
      cellRenderer: (p: any) => {
        const libelle = p.data?.libelle ?? '';
        const attente = this.clientsEnAttente()[p.data?.produitId];
        if (!attente) {
          return libelle;
        }
        const personnes = Math.max(attente.nbClients, attente.nbDemandes);
        const pluriel = personnes > 1 ? 'clients attendent' : 'client attend';
        return (
          `${libelle} <span class="badge rounded-pill bg-danger-subtle text-danger-emphasis ms-1" ` +
          `title="${personnes} ${pluriel} ce produit — ${attente.quantiteDue} unité(s) due(s)">` +
          `<i class="fa-solid fa-user-plus"></i> ${personnes}</span>`
        );
      },
    },
    {
      field: 'currentStock',
      headerName: 'Stock',
      width: 75,
      sortable: true,
      type: 'numericColumn',
      cellStyle: (params: any) =>
        params.value === 0 ? { color: '#dc3545', fontWeight: 700 } : params.value <= 2 ? { color: '#fd7e14', fontWeight: 600 } : null,
    },
    {
      field: 'quantite',
      headerName: 'Qté',
      width: 90,
      editable: true,
      type: 'numericColumn',
      cellEditor: 'agNumberCellEditor',
      cellRenderer(params: any) {
        const ligne: SuggestionLigneEnrichie = params.data;
        if (!ligne) {
          return String(params.value ?? 0);
        }
        const qty: number = params.value ?? 0;
        const lock = ligne.quantiteModifieeManuel
          ? `<span class="ag-lock-icon" title="Quantité verrouillée (modifiée manuellement)">🔒</span> `
          : '';
        const colis = ligne.qteColis ?? 1;
        const qteMin = ligne.qteMinimaleCommande ?? 0;

        // Avertissement : qté non multiple du colisage
        const colisWarn =
          colis > 1 && qty % colis !== 0
            ? `<span class="ag-colis-warn" title="⚠ Non multiple du colisage (colis = ${colis})">⚠</span>`
            : '';
        // Avertissement : qté sous le minimum fournisseur
        const minWarn =
          qteMin > 0 && qty < qteMin
            ? `<span class="ag-min-warn" title="⚠ Qté sous le minimum fournisseur (min = ${qteMin})">🔻</span>`
            : '';
        // Badge colisage si contrainte configurée
        const colisBadge = colis > 1 ? `<span class="ag-colis-badge" title="Colis de ${colis} unités">×${colis}</span>` : '';

        return `<div class="ag-qty-cell">${lock}${qty}${colisWarn}${minWarn}${colisBadge}</div>`;
      },
      cellStyle(params: any) {
        const ligne: SuggestionLigneEnrichie = params.data;
        if (!ligne) {
          return null;
        }
        const qty: number = params.value ?? 0;
        const colis = ligne.qteColis ?? 1;
        const qteMin = ligne.qteMinimaleCommande ?? 0;
        const hasColisError = colis > 1 && qty % colis !== 0;
        const hasMinError = qteMin > 0 && qty < qteMin;
        if (hasColisError || hasMinError) {
          return {
            backgroundColor: '#fff8e1',
            borderColor: '#f59e0b',
            color: '#92400e',
            fontWeight: 700,
          };
        }
        return ligne.quantiteModifieeManuel
          ? { backgroundColor: '#fffbeb', borderColor: '#f59e0b', fontWeight: 700, color: '#92400e' }
          : ligne.quantiteModifiee
            ? { backgroundColor: '#eff6ff', fontWeight: 600 }
            : null;
      },
      tooltipValueGetter(params: any) {
        const ligne: SuggestionLigneEnrichie = params.data;
        if (!ligne) {
          return null;
        }
        const parts: string[] = [];
        const colis = ligne.qteColis ?? 1;
        const qteMin = ligne.qteMinimaleCommande ?? 0;
        if (colis > 1) {
          parts.push(`Colisage : ${colis} unités/colis`);
        }
        if (qteMin > 0) {
          parts.push(`Minimum commande : ${qteMin} unités`);
        }
        if (ligne.quantiteModifieeManuel) {
          parts.push('🔒 Quantité modifiée manuellement');
        }
        return parts.length > 0 ? parts.join(' | ') : null;
      },
    },
    {
      field: 'joursRestants',
      headerName: 'Couv. act.',
      sortable: true,
      width: 110,
      type: 'numericColumn',
      valueFormatter(params: any) {
        const ligne: SuggestionLigneEnrichie = params.data;
        // Stock négatif ou nul → rupture confirmée, afficher "Rupture" plutôt que "0j"
        if (ligne && ligne.currentStock <= 0) {
          return 'Rupture';
        }
        return params.value != null ? `${params.value}j` : '—';
      },
      cellStyle(params: any) {
        const ligne: SuggestionLigneEnrichie = params.data;
        if (ligne && ligne.currentStock <= 0) {
          return { color: '#dc3545', fontWeight: 700 };
        }
        if (params.value == null) {
          return null;
        }
        if (params.value < 7) {
          return { color: '#dc3545', fontWeight: 700 };
        }
        if (params.value < 30) {
          return { color: '#fd7e14' };
        }
        return null;
      },
    },
    {
      // Simulation "après commande" — calculé depuis stock + quantite commandée + VMM
      headerName: 'Couv. après',
      colId: 'couv_apres',
      sortable: false,
      width: 110,
      type: 'numericColumn',
      tooltipValueGetter: () => 'Couverture estimée si la commande est reçue',
      valueGetter(params: any) {
        const l: SuggestionLigneEnrichie = params.data;
        if (!l?.consommationMensuelle) {
          return null;
        }
        const vals = Object.values(l.consommationMensuelle);
        if (vals.length === 0) {
          return null;
        }
        const vmm = vals.reduce((s, v) => s + v, 0) / vals.length;
        if (vmm <= 0) {
          return null;
        }
        // GREATEST(0, stock) : un stock négatif compensé par la commande donne le vrai résultat
        const stockBase = Math.max(0, l.currentStock);
        const stockApres = stockBase + l.quantite;
        return Math.round((stockApres / vmm) * 30);
      },
      valueFormatter: (params: any) => (params.value != null ? `${params.value}j` : '—'),
      cellStyle(params: any) {
        if (params.value == null) {
          return { color: '#9ca3af' };
        }
        if (params.value < 7) {
          return { color: '#dc3545', fontWeight: 700 };
        }
        if (params.value < 30) {
          return { color: '#fd7e14' };
        }
        return { color: '#16a34a', fontWeight: 600 };
      },
    },
    {
      field: 'prixAchat',
      headerName: 'P.A',
      width: 100,
      sortable: true,
      type: 'numericColumn',
      valueFormatter: (params: any) => (params.value != null ? formatNumber(Number(params.value)) : '—'),
    },
  ];
  private readonly actionsColumnDef: ColDef<SuggestionLigneEnrichie> = {
    headerName: '',
    colId: 'actions',
    width: 100,
    //   pinned: 'right' as const,
    sortable: false,
    resizable: false,
    suppressMovable: true,
    suppressSizeToFit: true,
    cellRenderer: SuggestionProduitActionsComponent,
  };
  // ── Colonnes de consommation mensuelle (3 derniers mois) ─────────────────
  private readonly moisColumnDefs: ColDef<SuggestionLigneEnrichie>[] = this.currentMoisKeys.map(mois => ({
    headerName: mois,
    colId: `conso_${mois}`,
    sortable: false,
    resizable: true,
    width: 110,
    type: 'numericColumn',
    valueGetter: (params: any) => params.data?.consommationMensuelle?.[mois] ?? 0,
    valueFormatter: (params: any) => (params.value > 0 ? String(params.value) : '—'),
    cellStyle: { fontSize: '11px', color: '#6b7280' },
  }));
  // ── Colonne VMM + tendance (insérée juste avant les colonnes mois) ───────
  private readonly vmmColDef: ColDef<SuggestionLigneEnrichie> | null =
    this.currentMoisKeys.length >= 2
      ? {
          headerName: 'VMM ↑↓',
          colId: 'vmm_tendance',
          width: 90,
          sortable: true,
          type: 'numericColumn',
          valueGetter: (params: any) => {
            const conso: Record<string, number> | undefined = params.data?.consommationMensuelle;
            if (!conso) {
              return null;
            }
            const vals = this.currentMoisKeys.map(k => conso[k] ?? 0);
            return Math.round(vals.reduce((s, v) => s + v, 0) / vals.length);
          },
          cellRenderer: (params: any) => {
            if (params.value == null) {
              return '—';
            }
            const conso: Record<string, number> | undefined = params.data?.consommationMensuelle;
            if (!conso) {
              return String(params.value);
            }
            const vals = this.currentMoisKeys.map(k => conso[k] ?? 0);
            if (vals.length < 2) {
              return String(params.value);
            }
            const moitie = Math.floor(vals.length / 2);
            const debut = vals.slice(0, moitie).reduce((s, v) => s + v, 0) / moitie;
            const fin = vals.slice(moitie).reduce((s, v) => s + v, 0) / (vals.length - moitie);
            const diff = fin - debut;
            const arrow = diff > 1 ? '↑' : diff < -1 ? '↓' : '↔';
            const color = diff > 1 ? '#16a34a' : diff < -1 ? '#dc2626' : '#6b7280';
            return `<span style="color:${color};font-weight:600">${params.value} ${arrow}</span>`;
          },
          tooltipValueGetter(params: any) {
            if (params.value == null) {
              return 'Données insuffisantes';
            }
            return `VMM moyen: ${params.value} unités/mois`;
          },
        }
      : null;
  /** Colonnes complètes (base + VMM + mois + actions) construites à l'initialisation. */
  columnDefs: ColDef<SuggestionLigneEnrichie>[] = [
    ...this.baseColumnDefs,
    ...(this.vmmColDef ? [this.vmmColDef, ...this.moisColumnDefs] : this.moisColumnDefs),
    this.actionsColumnDef,
  ];

  constructor() {
    effect(() => {
      const data = this.lignes();
      if (this.gridApi) {
        this.gridApi.setGridOption('rowData', data);
        this.gridApi.setGridOption('quickFilterText', this.searchText());
      }
    });
    // Le dû client arrive après les lignes : sans ce rafraîchissement, les badges ne
    // s'affichent qu'au prochain redessin de la grille.
    effect(() => {
      this.clientsEnAttente();
      this.gridApi?.refreshCells({ columns: ['libelle'], force: true });
    });
  }

  /** Nombre de lignes filtrées — les lignes chargées sont déjà filtrées par le backend. */
  get nbFilteredLignes(): number {
    return this.lignes().length;
  }

  private static buildLast3MoisKeys(): string[] {
    const now = new Date();
    const keys: string[] = [];
    for (let i = 3; i >= 1; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      keys.push(SuggestionProduitPanelComponent.MOIS_LABELS[d.getMonth()]);
    }
    return keys;
  }

  readonly getRowId = (params: any): string => String(params.data?.id ?? `${params.data?.produitId}-${params.data?.libelle}`);

  onGridReady(event: GridReadyEvent): void {
    this.gridApi = event.api;
    this.gridApi.setGridOption('rowData', this.lignes());
  }

  onSelectionChanged(): void {
    const selected = (this.gridApi?.getSelectedRows() as SuggestionLigneEnrichie[]) ?? [];
    this.selectedLignes.set(selected);
    this.selectionChanged.emit(selected);
  }

  onCellValueChanged(event: CellValueChangedEvent): void {
    if (event.column.getColId() !== 'quantite') {
      return;
    }
    const ligne = event.data as SuggestionLigneEnrichie;
    const qte = Number(event.newValue);
    if (!Number.isFinite(qte) || qte < 0) {
      event.node.setDataValue('quantite', event.oldValue);
      return;
    }
    this.quantiteChanged.emit({ ligne, qte });
  }

  // ── Méthodes appelées par SuggestionProduitActionsComponent ──────────────

  onCellClicked(_event: CellClickedEvent): void {
    // Actions handled by SuggestionProduitActionsComponent renderer
  }

  onResetLigne(ligne: SuggestionLigneEnrichie): void {
    this.resetQte.emit(ligne);
  }

  onComparerLigne(ligne: SuggestionLigneEnrichie): void {
    this.comparerRequest.emit(ligne);
  }

  // ─── Pagination & filtres ────────────────────────────────────────────────────

  onSupprimerLigne(ligne: SuggestionLigneEnrichie): void {
    this.ligneSupprimer.emit(ligne);
  }

  setUrgenceFilter(val: string): void {
    this.urgenceFilter.set(val);
    this._clearSelection();
    this.gridApi?.onFilterChanged();
    // Désactiver les checkboxes quand un filtre urgence est actif
    this.gridApi?.setGridOption('rowSelection', {
      mode: 'multiRow',
      checkboxes: val === 'TOUS',
      headerCheckbox: val === 'TOUS',
      enableClickSelection: false,
    });
    this.filterChange.emit({ search: this.searchText(), urgence: val });
  }

  onCommanderFiltre(): void {
    const lignes = this.lignes();
    if (lignes.length === 0) {
      return;
    }
    this.commanderFiltre.emit(lignes);
  }

  onSupprimerFiltrees(): void {
    const lignes = this.lignes();
    if (lignes.length === 0) {
      return;
    }
    this.lignesSupprimer.emit(lignes);
  }

  onSearchInput(value: string): void {
    this.searchText.set(value);
    this._clearSelection();
    // Quick filter AG Grid — côté client, pas de rechargement backend
    this.gridApi?.setGridOption('quickFilterText', value);
  }

  goToPage(p: number): void {
    // Garde restaurée avec `totalPages` : sans elle, on pouvait paginer hors bornes.
    if (p < 0 || p >= this.totalPages()) {
      return;
    }
    this._clearSelection();
    this.pageChange.emit({ page: p, rows: this.rows() });
  }

  onSupprimerSelection(): void {
    this.lignesSupprimer.emit(this.selectedLignes());
  }

  // ─── Bulk delete sélection ───────────────────────────────────────────────────

  onProduitSelected(produit: ProduitSearch | null): void {
    if (!produit) {
      this.produitEnCours.set(null);
      return;
    }
    this.produitEnCours.set(produit);
    this.quantiteSaisie.set(1);
    // Laisser l'overlay autocomplete se fermer avant de prendre le focus
    setTimeout(() => {
      const el = this.quantityBoxRef()?.nativeElement;
      el?.focus();
      el?.select();
    }, 80);
  }

  // ─── Ajout produit via autocomplete + quantité ───────────────────────────────

  onAjouter(): void {
    const produit = this.produitEnCours();
    if (!produit) {
      return;
    }
    const produitId = produit.id;
    const fournisseurProduitId = produit.fournisseurProduit?.id;
    if (!produitId || !fournisseurProduitId) {
      return;
    }
    const quantite = Number(this.quantiteSaisie()) || 1;
    this.ajouterProduit.emit({ produitId, fournisseurProduitId, quantite });
    this.produitEnCours.set(null);
    this.quantiteSaisie.set(1);
    requestAnimationFrame(() => {
      this.searchComp()?.reset();
      this.searchComp()?.getFocus();
    });
  }

  canValider(): boolean {
    const s = this.fournisseur()?.statut;
    return s === 'GENEREE' || s === 'OPEN' || s === 'EN_ATTENTE_VALIDATION';
  }

  private _clearSelection(): void {
    this.gridApi?.deselectAll();
    this.selectedLignes.set([]);
  }
}
