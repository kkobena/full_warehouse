import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  contentChild,
  DestroyRef,
  ElementRef,
  inject,
  input,
  linkedSignal,
  model,
  output,
  signal,
  TemplateRef,
  viewChild,
  ViewEncapsulation,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { NgbPagination } from '@ng-bootstrap/ng-bootstrap';

import { HintComponent } from '../hint/hint.component';
import { SelectComponent } from '../select/select.component';

import { NavigationClavierTableau } from './navigation-clavier-tableau';
import { AppTableColumn, AppTableHost, AppTableLazyLoadEvent } from './table.types';

/** Les tailles de page proposées quand l'écran n'en donne pas : le jeu le plus répandu de l'application. */
export const ROWS_PER_PAGE_OPTIONS_DEFAUT: readonly number[] = [5, 10, 15, 20, 30, 50];

/**
 * Préfixe des tailles de page choisies par l'utilisateur, mémorisées sur son poste : une entrée par
 * page et par tableau, `<préfixe>:<page>:<tableau>`.
 */
export const PREFIXE_CLE_LIGNES_PAR_PAGE = 'pharma-smart.table.lignes-par-page';

function lireLignesParPage(cle: string): number | null {
  try {
    const valeur = Number(localStorage.getItem(cle));
    return Number.isInteger(valeur) && valeur > 0 ? valeur : null;
  } catch {
    // Stockage indisponible (navigation privée, quota) : la taille de l'écran s'applique.
    return null;
  }
}

function enregistrerLignesParPage(cle: string, taille: number): void {
  try {
    localStorage.setItem(cle, String(taille));
  } catch {
    // Préférence perdue, sans conséquence sur l'affichage en cours.
  }
}

/** En deçà, le tableau n'est pas plafonné : quelques lignes visibles valent moins que le défilement de la page. */
const HAUTEUR_AUTO_MIN = 300;

/** Le jour laissé sous le pied du tableau, pour qu'il ne colle pas au bord de l'écran. */
const MARGE_BASSE = 16;

/** La marge d'une modale ou d'un panneau sous son pied (`--bs-modal-margin`). */
const MARGE_FENETRE = 28;

/**
 * Le bas de la place visible pour le tableau : celui de la fenêtre, moins le pied et la marge de la
 * modale ou du panneau qui le contient. Pas celui d'un ancêtre qui défile : une colonne dont la
 * hauteur suit son contenu rapetisse avec le tableau, et le tableau avec elle, sans fin.
 */
function calculerBasVisible(element: Element): number {
  const fenetre = element.closest('.modal-content, .offcanvas');
  if (!fenetre) {
    return window.innerHeight;
  }
  const pied = fenetre.querySelector<HTMLElement>(':scope > .modal-footer, :scope > .offcanvas-footer');
  return window.innerHeight - (pied?.offsetHeight ?? 0) - MARGE_FENETRE;
}

/**
 * L'espace qui suit le tableau jusqu'au bas de la page : marge intérieure et bordure de la carte
 * qui l'entoure (17 px pour `app-card`), pas les 16 px supposés. Un pixel de trop suffit : la page
 * déborde, la barre de défilement apparaît, la largeur diminue, la barre de navigation repasse
 * sur une ligne ou sur deux, le tableau se recalcule, la barre disparaît… et la page « s'anime »
 * en boucle. Au-delà de quelques marges, c'est du contenu sous le tableau : la page défile de
 * toute façon, on s'en tient à la marge par défaut.
 */
function calculerEspaceSous(element: Element): number {
  if (element.closest('.modal-content, .offcanvas')) {
    return MARGE_BASSE;
  }
  const sous = document.body.getBoundingClientRect().bottom - element.getBoundingClientRect().bottom;
  return sous > MARGE_BASSE && sous <= MARGE_BASSE * 4 ? sous : MARGE_BASSE;
}

/** Les composants qui entourent le tableau, du plus haut au plus proche : « app-layout>app-card ». */
function cheminDesComposants(element: Element): string {
  const balises: string[] = [];
  for (let parent = element.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
    if (parent.tagName.includes('-')) {
      balises.unshift(parent.tagName.toLowerCase());
    }
  }
  return balises.join('>');
}

/**
 * **Deux modes.** En client-side (défaut), la table trie et pagine elle-même le tableau
 * `value`. En `lazy`, elle n'affiche que ce qu'on lui donne et signale ses besoins via
 * `(onLazyLoad)` — c'est au parent de recharger.
 *
 * Prend aussi en charge le regroupement de lignes (`groupRowsBy` + template `#groupheader`,
 * équivalent de `rowGroupMode="subheader"`), les colonnes figées (directive
 * `[appFrozenColumn]`, équivalent de `pFrozenColumn`) et l'édition en ligne (composant
 * `<app-editable-cell>`, équivalent de `pEditableColumn` / `p-celleditor`).
 *
 * **Master/detail** : `[appRowToggler]` (posé sur un bouton de la ligne) déplie le
 * template `#expandedrow`, équivalent de `pRowToggler`. Sa `<td>` hérite d'un padding à
 * zéro (convention partagée par les écrans encore sur `p-table`) : pour un contenu qui a
 * besoin d'air (ex. un `<app-card>` de détail), l'envelopper dans un
 * `<div class="app-table__expanded-content">` plutôt que de le poser sur la `<td>` elle-même.
 *
 * **Défilement.** Par défaut (`[scrollable]`), l'en-tête reste collé et le corps défile dans la
 * place qui reste jusqu'au bas de l'écran — ou de la modale, de son pied exclu —, la pagination
 * restant visible. `scrollHeight` impose une hauteur. Un tableau qui
 * commence trop bas, ou imbriqué dans un autre, n'est pas plafonné : il suit la page.
 *
 * **Taille de page.** Avec `[paginator]`, un sélecteur propose `rowsPerPageOptions`
 * ({@link ROWS_PER_PAGE_OPTIONS_DEFAUT} par défaut) ; `[showRowsPerPageOptions]="false"` le masque.
 * Le choix de l'utilisateur est mémorisé dans son localStorage, par page et par tableau. Le tableau
 * se reconnaît aux composants qui l'entourent et à son rang parmi ses semblables ; un même composant
 * réutilisé sur une page (un onglet par nature, par exemple) se distingue par `rowsStorageKey`.
 * En `lazy`, la reprise passe par un `(onLazyLoad)` : le parent doit lire `event.rows`.
 *
 * @example
 * <app-data-table [value]="produits()" [paginator]="true" [rows]="10" [stripedRows]="true">
 *   <ng-template #header>
 *     <tr><th appSortableHeader="libelle">Libellé</th><th>Prix</th></tr>
 *   </ng-template>
 *   <ng-template #body let-produit>
 *     <tr><td>{{ produit.libelle }}</td><td>{{ produit.prix }}</td></tr>
 *   </ng-template>
 * </app-data-table>
 */
@Component({
  selector: 'app-data-table',
  imports: [NgTemplateOutlet, FormsModule, NgbPagination, SelectComponent, HintComponent],
  providers: [{ provide: AppTableHost, useExisting: DataTableComponent }, NavigationClavierTableau],
  templateUrl: './data-table.component.html',
  styleUrl: './data-table.component.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DataTableComponent<T = Record<string, unknown>> implements AppTableHost {
  readonly value = input.required<readonly T[]>();

  /** Colonnes transmises au template `#header` ; facultatif si le `<thead>` est écrit à la main. */
  readonly columns = input<readonly AppTableColumn<T>[]>([]);

  readonly loading = input<boolean>(false);

  readonly paginator = input<boolean>(false);

  readonly rows = model<number>(10);

  readonly rowsPerPageOptions = input<readonly number[]>(ROWS_PER_PAGE_OPTIONS_DEFAUT);

  /** Affiche le sélecteur de taille de page (avec `[paginator]`). */
  readonly showRowsPerPageOptions = input<boolean>(true);

  /**
   * Nom du tableau dans la page, pour mémoriser sa taille de page. Facultatif : seulement quand un
   * même composant porte plusieurs tableaux qu'on ne distingue pas autrement (un par onglet).
   */
  readonly rowsStorageKey = input<string>('');

  /** Nombre total côté serveur. Requis en mode `lazy`. */
  readonly totalRecords = input<number | undefined>(undefined);

  readonly lazy = input<boolean>(false);

  /** Index de la première ligne affichée. Piloté par le parent en mode `lazy`. */
  readonly first = model<number>(0);

  /** Propriété identifiante — sert au suivi des lignes, à la sélection et au dépliage. */
  readonly dataKey = input<string>('');

  readonly selectionMode = input<'single' | 'multiple' | null>(null);

  readonly selection = model<T | T[] | null>(null);

  readonly stripedRows = input<boolean>(false);

  readonly showGridlines = input<boolean>(false);

  readonly size = input<'small' | 'normal' | 'large'>('normal');

  /**
   * Fige l'en-tête et fait défiler le corps. Sans `scrollHeight`, la hauteur suit la place laissée
   * jusqu'au bas de l'écran (ou de la modale).
   */
  readonly scrollable = input<boolean>(true);

  /** Hauteur imposée du corps (`calc(100vh - 220px)`…) ; vide, elle se calcule sur la place visible. */
  readonly scrollHeight = input<string>('');

  readonly showCurrentPageReport = input<boolean>(false);

  /**
   * Rappelle sous le `#caption` comment parcourir le tableau au clavier, quand il porte un champ
   * `appChampRechercheTableau`.
   */
  readonly aideClavier = input<boolean>(true);

  /** Gabarit du compteur. Jetons `{first}`, `{last}`, `{totalRecords}`, comme `p-table`. */
  readonly currentPageReportTemplate = input<string>('Affichage de {first} à {last} sur {totalRecords} entrées');

  /** Texte affiché quand aucun template `#emptymessage` n'est fourni. */
  readonly emptyMessage = input<string>('Aucune donnée');

  readonly onLazyLoad = output<AppTableLazyLoadEvent>();

  readonly onPage = output<{ first: number; rows: number }>();

  readonly onSort = output<{ field: string; order: 1 | -1 }>();

  readonly onRowSelect = output<{ data: T; originalEvent: Event }>();

  readonly onRowUnselect = output<{ data: T; originalEvent: Event }>();
  /**
   * Propriété de regroupement — reprend `groupRowsBy` de `p-table` (mode `rowGroupMode="subheader"`).
   * Suppose les lignes déjà contiguës sur ce champ (via `initialSortField` ou un tri serveur en
   * mode `lazy`) : comme `p-table`, la table ne re-trie pas pour regrouper, elle détecte juste
   * les ruptures de valeur dans l'ordre déjà affiché.
   */
  readonly groupRowsBy = input<string>('');
  /** Tri initial, avant toute interaction — reprend `sortField`/`sortOrder` de `p-table`. */
  readonly initialSortField = input<string>('');
  readonly initialSortOrder = input<1 | -1>(1);
  /**
   * Champs inspectés par `filterGlobal`. Vide = toutes les propriétés de la ligne.
   * Reprend `globalFilterFields` de `p-table`.
   */
  readonly globalFilterFields = input<readonly string[]>([]);
  protected readonly headerTemplate = contentChild<TemplateRef<unknown>>('header');
  protected readonly bodyTemplate = contentChild<TemplateRef<unknown>>('body');
  protected readonly footerTemplate = contentChild<TemplateRef<unknown>>('footer');
  protected readonly captionTemplate = contentChild<TemplateRef<unknown>>('caption');
  protected readonly emptyMessageTemplate = contentChild<TemplateRef<unknown>>('emptymessage');
  protected readonly expandedRowTemplate = contentChild<TemplateRef<unknown>>('expandedrow');

  // `linkedSignal`, pas `signal(this.initialSortField())` : un signal d'entrée n'est
  // garanti résolu qu'après la construction, un `signal()` initialisé dans un champ de
  // classe capturerait sa valeur par défaut. `linkedSignal` seed correctement depuis
  protected readonly groupHeaderTemplate = contentChild<TemplateRef<unknown>>('groupheader');
  protected readonly pageCount = computed(() => (this.rows() > 0 ? Math.ceil(this.recordCount() / this.rows()) : 0));
  /**
   * Les tailles proposées, la taille courante comprise : un écran qui part sur 12 lignes ne doit
   * pas afficher un sélecteur vide.
   */
  protected readonly pageSizeOptions = computed(() =>
    [...new Set([...this.rowsPerPageOptions(), this.rows()])].filter(taille => taille > 0).sort((a, b) => a - b),
  );
  protected readonly afficherTaillesDePage = computed(() => this.showRowsPerPageOptions() && this.pageSizeOptions().length > 1);
  protected readonly currentPage = computed(() => (this.rows() > 0 ? Math.floor(this.first() / this.rows()) + 1 : 1));
  /**
   * Colspan du message « vide » et de la ligne de chargement.
   *
   * La quasi-totalité des écrans écrit son `<thead>` à la main via le template `#header`
   * plutôt que de fournir `[columns]` — `columns()` est alors vide. Un repli à `1` posait
   * le message dans la seule première colonne au lieu de l'étaler sur toute la largeur du
   * tableau. Les navigateurs plafonnent un `colspan` excessif au nombre réel de colonnes
   * de la ligne, donc une valeur large ici couvre le cas générique sans obliger chaque
   * écran à déclarer `[columns]`.
   */
  protected readonly columnCount = computed(() => this.columns().length || 100);
  protected readonly tableClasses = computed(() => {
    const classes = ['table', 'app-table'];
    if (this.stripedRows()) {
      classes.push('table-striped');
    }
    if (this.showGridlines()) {
      classes.push('table-bordered');
    }
    if (this.selectionMode()) {
      classes.push('table-hover');
    }
    if (this.size() === 'small') {
      classes.push('table-sm');
    }
    return classes.join(' ');
  });
  protected readonly currentPageReport = computed(() => {
    const total = this.recordCount();
    if (total === 0) {
      return this.currentPageReportTemplate().replace('{first}', '0').replace('{last}', '0').replace('{totalRecords}', '0');
    }
    const first = this.first() + 1;
    const last = Math.min(this.first() + this.rows(), total);
    return this.currentPageReportTemplate()
      .replace('{first}', String(first))
      .replace('{last}', String(last))
      .replace('{totalRecords}', String(total));
  });
  // l'entrée tout en restant réinscriptible ensuite par `toggleSort`.
  private readonly _sortField = linkedSignal<string>(() => this.initialSortField());
  readonly sortField = this._sortField.asReadonly();
  private readonly _sortOrder = linkedSignal<1 | -1>(() => this.initialSortOrder());
  readonly sortOrder = this._sortOrder.asReadonly();
  private readonly expandedKeys = signal<ReadonlySet<unknown>>(new Set());
  /** Terme du filtre global, posé par `filterGlobal()`. */
  private readonly globalFilter = signal<string>('');
  private readonly filteredRows = computed(() => {
    const rows = this.value();
    const term = this.globalFilter().trim().toLowerCase();

    // En `lazy`, `value` est la page renvoyée par le serveur : filtrer ici masquerait des
    // lignes de la page courante sans toucher aux autres, et le total afficherait un
    // décompte faux. Le filtrage doit alors être fait côté serveur.
    if (!term || this.lazy()) {
      return rows;
    }

    const fields = this.globalFilterFields();
    return rows.filter(row => {
      const record = row as Record<string, unknown>;
      const keys = fields.length ? fields : Object.keys(record);
      return keys.some(key =>
        String(record[key] ?? '')
          .toLowerCase()
          .includes(term),
      );
    });
  });
  /** Total des enregistrements : fourni par le serveur en `lazy`, déduit sinon. */
  protected readonly recordCount = computed(() => this.totalRecords() ?? this.filteredRows().length);
  private readonly sortedRows = computed(() => {
    const rows = this.filteredRows();
    const field = this._sortField();
    // En `lazy`, le tri est fait par le serveur : retrier ici mélangerait la page courante.
    if (this.lazy() || !field) {
      return rows;
    }
    const order = this._sortOrder();
    return [...rows].sort((left, right) => this.compare(this.readField(left, field), this.readField(right, field)) * order);
  });
  protected readonly displayedRows = computed(() => {
    const rows = this.sortedRows();
    // En `lazy`, `value` est déjà la page courante.
    if (this.lazy() || !this.paginator()) {
      return rows;
    }
    const start = this.first();
    return rows.slice(start, start + this.rows());
  });

  /** La hauteur calculée sur la place visible ; nulle quand le tableau suit la page. */
  protected readonly hauteurAuto = signal<string | null>(null);

  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');
  private readonly piedDePagination = viewChild<ElementRef<HTMLElement>>('piedDePagination');
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly router = inject(Router, { optional: true });
  private readonly destroyRef = inject(DestroyRef);
  protected readonly navigationClavier = inject(NavigationClavierTableau);

  /** Clé de la taille mémorisée, connue une fois le tableau rendu (elle lit le DOM). */
  private cleLignesParPage: string | null = null;

  constructor() {
    afterNextRender(() => {
      this.reprendreLignesParPage();
      this.suivreLeConteneur();
    });
  }

  /**
   * Recalcule la hauteur quand la page change de taille : fenêtre redimensionnée, filtres qui
   * passent à la ligne, indicateurs chargés au-dessus du tableau.
   */
  private suivreLeConteneur(): void {
    const ajuster = (): void => this.ajusterHauteur();
    window.addEventListener('resize', ajuster);
    const observateur = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(ajuster);
    observateur?.observe(document.body);
    this.destroyRef.onDestroy(() => {
      window.removeEventListener('resize', ajuster);
      observateur?.disconnect();
    });
    ajuster();
  }

  private ajusterHauteur(): void {
    const scroller = this.scroller()?.nativeElement;
    if (
      !scroller ||
      !this.scrollable() ||
      this.scrollHeight() ||
      this.element.nativeElement.parentElement?.closest('.app-table__scroller')
    ) {
      this.hauteurAuto.set(null);
      return;
    }
    const bas = calculerBasVisible(this.element.nativeElement);
    const pied = this.piedDePagination()?.nativeElement.offsetHeight ?? 0;
    const espaceSous = calculerEspaceSous(this.element.nativeElement);
    const disponible = Math.floor(bas - scroller.getBoundingClientRect().top - pied - espaceSous);
    this.hauteurAuto.set(disponible >= HAUTEUR_AUTO_MIN ? `${disponible}px` : null);
  }

  /**
   * Reprend la taille de page mémorisée pour ce tableau de cette page. Seulement si le tableau
   * propose le sélecteur et que la taille fait partie de ses choix : un écran à 5 lignes fixes n'a
   * pas à en afficher 50. Après le premier rendu : la clé se calcule sur le DOM en place.
   */
  private reprendreLignesParPage(): void {
    this.cleLignesParPage = this.construireCleLignesParPage();
    const memorisee = lireLignesParPage(this.cleLignesParPage);
    if (
      memorisee === null ||
      memorisee === this.rows() ||
      !this.paginator() ||
      !this.showRowsPerPageOptions() ||
      !this.rowsPerPageOptions().includes(memorisee)
    ) {
      return;
    }
    this.rows.set(memorisee);
    this.first.set(0);
    // En `lazy`, le parent a lancé sa première page avec sa propre taille : il recharge avec la
    // taille reprise.
    if (this.lazy()) {
      this.onPage.emit({ first: 0, rows: memorisee });
      this.emitLazyLoad();
    }
  }

  /**
   * `<préfixe>:<page>:<tableau>`. La page est la route sans paramètres, ses identifiants
   * neutralisés (`/client/12` et `/client/15` partagent la préférence). Le tableau est sa clé
   * explicite, sinon les composants qui l'entourent et son rang parmi les tableaux du même chemin.
   */
  private construireCleLignesParPage(): string {
    const url = this.router?.url ?? location.pathname;
    const page = url.split(/[?#;]/)[0].replace(/\/\d+(?=\/|$)/g, '/:id');
    let tableau = this.rowsStorageKey();
    if (!tableau) {
      const hote = this.element.nativeElement;
      const chemin = cheminDesComposants(hote);
      const rang = Array.from(document.querySelectorAll('app-data-table'))
        .filter(autre => cheminDesComposants(autre) === chemin)
        .indexOf(hote);
      tableau = `${chemin}#${Math.max(rang, 0)}`;
    }
    return `${PREFIXE_CLE_LIGNES_PAR_PAGE}:${page}:${tableau}`;
  }

  // --- AppTableHost : consommé par [appSortableHeader] et [appRowToggler] ---

  toggleSort(field: string): void {
    // Même champ → on inverse le sens ; nouveau champ → tri ascendant.
    const order: 1 | -1 = this._sortField() === field && this._sortOrder() === 1 ? -1 : 1;
    this._sortField.set(field);
    this._sortOrder.set(order);
    // Un changement de tri renvoie à la première page, sinon on regarde une page vide.
    this.first.set(0);

    this.onSort.emit({ field, order });
    this.emitLazyLoad();
  }

  isExpanded(row: unknown): boolean {
    return this.expandedKeys().has(this.keyOf(row));
  }

  toggleRow(row: unknown): void {
    const key = this.keyOf(row);
    this.expandedKeys.update(keys => {
      const next = new Set(keys);
      if (!next.delete(key)) {
        next.add(key);
      }
      return next;
    });
  }

  // --- Interactions ---

  /** Appelé par `[appSelectableRow]`, posée sur le `<tr>` du template `#body`. */
  selectRow(row: unknown, event: Event): void {
    const mode = this.selectionMode();
    if (!mode) {
      return;
    }
    const typed = row as T;

    if (mode === 'single') {
      const alreadySelected = this.isSelected(typed);
      this.selection.set(alreadySelected ? null : typed);
      (alreadySelected ? this.onRowUnselect : this.onRowSelect).emit({
        data: typed,
        originalEvent: event,
      });
      return;
    }

    const current = Array.isArray(this.selection()) ? [...(this.selection() as T[])] : [];
    const index = current.findIndex(item => this.keyOf(item) === this.keyOf(typed));
    if (index === -1) {
      current.push(typed);
      this.onRowSelect.emit({ data: typed, originalEvent: event });
    } else {
      current.splice(index, 1);
      this.onRowUnselect.emit({ data: typed, originalEvent: event });
    }
    this.selection.set(current);
  }

  /**
   * Bascule une ligne, appelée par `[appRowCheckbox]`.
   *
   * Distincte de `selectRow` : celle-ci n'agit qu'en présence d'un `selectionMode` et
   * émet `onRowSelect`/`onRowUnselect`, car elle traduit un clic sur la ligne. Une case à
   * cocher est explicite — elle doit fonctionner même sans `selectionMode`, sinon poser
   * une colonne de sélection obligerait à activer aussi la sélection au clic.
   */
  toggleSelection(row: unknown): void {
    const typed = row as T;
    const current = Array.isArray(this.selection()) ? [...(this.selection() as T[])] : [];
    const index = current.findIndex(item => this.keyOf(item) === this.keyOf(typed));

    if (index === -1) {
      current.push(typed);
    } else {
      current.splice(index, 1);
    }

    this.selection.set(current);
  }

  /**
   * Filtre les lignes sur un terme libre — remplace `filterGlobal` de `p-table`.
   *
   * Appelable depuis le template via une référence : `#table` puis
   * `table.filterGlobal($any($event.target).value)`.
   *
   * Le second paramètre de `p-table` (`'contains'`) n'est pas repris : c'était le seul
   * mode utilisé dans l'application, et il est ici le comportement unique.
   *
   * ⚠ Sans effet en mode `lazy` : la table ne détient que la page courante, filtrer
   * localement masquerait des lignes sans toucher aux autres et fausserait le total.
   */
  filterGlobal(term: string): void {
    this.globalFilter.set(term ?? '');
    // Un filtre qui rétrécit le jeu doit ramener à la première page.
    this.first.set(0);
  }

  isAllSelected(): boolean {
    const rows = this.value();
    if (!rows.length) {
      return false;
    }
    return rows.every(row => this.isSelected(row));
  }

  isPartiallySelected(): boolean {
    const rows = this.value();
    return rows.some(row => this.isSelected(row)) && !this.isAllSelected();
  }

  /**
   * Porte sur les lignes **affichées**, pas sur l'ensemble du jeu de données : en mode
   * `lazy`, la table ne connaît que la page courante. C'est aussi le comportement de
   * `p-tableheadercheckbox`.
   */
  toggleAll(): void {
    this.selection.set(this.isAllSelected() ? [] : [...this.value()]);
  }

  isSelected(row: unknown): boolean {
    const selection = this.selection();
    if (selection === null || selection === undefined) {
      return false;
    }
    const key = this.keyOf(row);
    return Array.isArray(selection) ? selection.some(item => this.keyOf(item) === key) : this.keyOf(selection) === key;
  }

  protected goToPage(page: number): void {
    const first = (page - 1) * this.rows();
    this.first.set(first);
    this.onPage.emit({ first, rows: this.rows() });
    this.emitLazyLoad();
  }

  protected changePageSize(value: unknown): void {
    const size = Number(value);
    if (!size) {
      return;
    }
    this.rows.set(size);
    enregistrerLignesParPage(this.cleLignesParPage ?? this.construireCleLignesParPage(), size);
    // Changer la taille de page invalide l'offset courant.
    this.first.set(0);
    this.onPage.emit({ first: 0, rows: size });
    this.emitLazyLoad();
  }

  protected trackRow(index: number, row: T): unknown {
    return this.dataKey() ? this.keyOf(row) : index;
  }

  /** Vrai si `row` ouvre un nouveau groupe — sa valeur de `groupRowsBy` diffère de la ligne précédente. */
  protected isGroupHeader(row: T, index: number): boolean {
    const field = this.groupRowsBy();
    if (!field) {
      return false;
    }
    if (index === 0) {
      return true;
    }
    const previous = this.displayedRows()[index - 1];
    return this.readField(row, field) !== this.readField(previous, field);
  }

  // --- Utilitaires ---

  private emitLazyLoad(): void {
    if (!this.lazy()) {
      return;
    }
    this.onLazyLoad.emit({
      first: this.first(),
      rows: this.rows(),
      sortField: this._sortField() || undefined,
      sortOrder: this._sortOrder(),
    });
  }

  /** Identifiant de ligne : la propriété `dataKey` si elle est définie, l'objet lui-même sinon. */
  private keyOf(row: unknown): unknown {
    const key = this.dataKey();
    return key && row && typeof row === 'object' ? (row as Record<string, unknown>)[key] : row;
  }

  private readField(row: T, field: string): unknown {
    return row && typeof row === 'object' ? (row as Record<string, unknown>)[field] : undefined;
  }

  private compare(left: unknown, right: unknown): number {
    if (left === right) {
      return 0;
    }
    if (left === null || left === undefined) {
      return -1;
    }
    if (right === null || right === undefined) {
      return 1;
    }
    if (typeof left === 'number' && typeof right === 'number') {
      return left - right;
    }
    // `localeCompare` gère les accents, indispensable sur des libellés français.
    return String(left).localeCompare(String(right), 'fr', { numeric: true });
  }
}
