import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Directive,
  effect,
  ElementRef,
  forwardRef,
  inject,
  Injector,
  input,
  OnDestroy,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { GridItemHTMLElement, GridStack, GridStackNode } from 'gridstack';
import { DashboardItem, GridPosition, WidgetAvailability } from '../../models/dashboard.model';
import { WidgetTileComponent } from '../widget-tile/widget-tile.component';
import { WidgetExpandedModalComponent } from '../widget-expanded-modal/widget-expanded-modal.component';

export const GRID_COLUMNS = 12;
/** En dessous, une seule colonne, dans l'ordre de lecture (gauche → droite, haut → bas). */
export const LARGEUR_ETROITE = 768;

/**
 * Grille du dashboard. Angular crée et détruit les tuiles ({@code @for}) ; GridStack ne fait que
 * les placer. Chaque tuile s'enregistre auprès de la grille par {@link DashboardGridItemDirective},
 * et la grille renvoie les positions qu'elle calcule : le store reste la seule source de vérité.
 */
@Component({
  selector: 'app-dashboard-grid',
  imports: [forwardRef(() => DashboardGridItemDirective), WidgetTileComponent],
  template: `
    <div #gridEl class="grid-stack" [class.is-editing]="editable()">
      @for (item of items(); track item.id) {
        <div class="grid-stack-item" [appDashboardGridItem]="item">
          <div class="grid-stack-item-content">
            <app-widget-tile
              [item]="item"
              [editMode]="editable()"
              [availability]="availability().get(item.id) ?? 'INCONNU'"
              (remove)="removeItem.emit(item.id)"
              (openSettings)="openSettings.emit(item.id)"
              (duplicate)="duplicateItem.emit(item.id)"
              (expand)="expand(item, $event)"
              (paramsChange)="paramsChange.emit({ id: item.id, params: $event })"
            />
          </div>
        </div>
      }
    </div>
  `,
  styleUrl: './dashboard-grid.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardGridComponent implements AfterViewInit, OnDestroy {
  readonly items = input.required<DashboardItem[]>();
  readonly availability = input.required<Map<string, WidgetAvailability>>();
  readonly editable = input(false);

  /** Positions recalculées par la grille (tassement compris). */
  readonly positionsChange = output<GridPosition[]>();
  /** Déplacement ou redimensionnement à la souris. */
  readonly userChanged = output();
  readonly removeItem = output<string>();
  readonly openSettings = output<string>();
  readonly duplicateItem = output<string>();
  readonly paramsChange = output<{ id: string; params: Record<string, string> }>();

  private readonly modal = inject(NgbModal);
  private readonly injector = inject(Injector);
  private readonly gridEl = viewChild.required<ElementRef<HTMLElement>>('gridEl');
  private grid: GridStack | null = null;
  /** Tuiles rendues avant la création de la grille : les enfants s'initialisent avant le parent. */
  private readonly pending = new Set<HTMLElement>();

  /** Écran étroit : la grille passe sur une colonne, en lecture seule (la disposition enregistrée reste à 12). */
  private readonly media = typeof window.matchMedia === 'function' ? window.matchMedia(`(max-width: ${LARGEUR_ETROITE}px)`) : null;
  private readonly etroit = signal(this.media?.matches ?? false);

  constructor() {
    effect(() => {
      const statique = !this.editable() || this.etroit();
      this.grid?.setStatic(statique);
    });
    const ecouter = (event: MediaQueryListEvent): void => this.etroit.set(event.matches);
    this.media?.addEventListener('change', ecouter);
    inject(DestroyRef).onDestroy(() => this.media?.removeEventListener('change', ecouter));
  }

  ngAfterViewInit(): void {
    const grid = GridStack.init(
      {
        column: GRID_COLUMNS,
        // Lignes de 40 px (format 3) : une tuile ordinaire en prend deux par ancienne ligne, le bandeau une seule
        cellHeight: 40,
        // haut / côtés : l'espacement vertical est resserré, le latéral garde la place de l'ombre
        margin: '4px 8px',
        mode: 'top',
        animate: true,
        staticGrid: !this.editable() || this.etroit(),
        // une colonne sous 768 px ; la disposition à 12 colonnes est gardée et revient en élargissant
        columnOpts: { breakpointForWindow: true, breakpoints: [{ w: LARGEUR_ETROITE, c: 1 }], layout: 'list' },
        // les contrôles de l'en-tête (réglages, menu, agrandir) ne déclenchent pas le déplacement
        draggable: {
          handle: '.widget-tile-header',
          cancel: 'input,textarea,button,select,option,app-select,app-button,app-split-button,.ng-select,.dropdown-menu',
        },
      },
      this.gridEl().nativeElement as GridItemHTMLElement,
    );
    if (!grid) return;
    this.grid = grid;
    this.pending.forEach(el => this.makeWidget(el));
    this.pending.clear();

    grid.on('change', (_event: Event, nodes: GridStackNode[]) => {
      // Positions recalculées pour une colonne : propres à l'affichage étroit, jamais enregistrées
      if (grid.getColumn() === GRID_COLUMNS) {
        this.positionsChange.emit(toPositions(nodes));
      }
    });
    grid.on('added', () => this.emitAllPositions());
    grid.on('dragstop', () => this.userChanged.emit());
    grid.on('resizestop', () => this.userChanged.emit());
    this.emitAllPositions();
  }

  ngOnDestroy(): void {
    this.grid?.destroy(false);
    this.grid = null;
  }

  /**
   * Ouvre la tuile en grand. L'injecteur de la grille est transmis à la fenêtre : sans lui, le
   * widget n'y trouverait pas la période du tableau de bord (DashboardContext).
   */
  protected expand(item: DashboardItem, asTable: boolean): void {
    const ref = this.modal.open(WidgetExpandedModalComponent, { size: 'xl', centered: true, injector: this.injector });
    const dialog = ref.componentInstance as WidgetExpandedModalComponent;
    dialog.item.set(asTable ? { ...item, params: { ...item.params, viz: 'TABLE' } } : item);
    dialog.availability.set(this.availability().get(item.id) ?? 'INCONNU');
  }

  register(el: HTMLElement): void {
    if (!this.grid) {
      this.pending.add(el);
      return;
    }
    this.makeWidget(el);
  }

  unregister(el: HTMLElement): void {
    this.pending.delete(el);
    // Angular retire lui-même l'élément du DOM : GridStack n'a qu'à oublier le nœud
    this.grid?.removeWidget(el, false, false);
  }

  private makeWidget(el: HTMLElement): void {
    // GridStack.init adopte déjà les tuiles présentes dans le DOM
    if (!(el as GridItemHTMLElement).gridstackNode) {
      this.grid?.makeWidget(el);
    }
  }

  private emitAllPositions(): void {
    if (this.grid?.getColumn() === GRID_COLUMNS) {
      this.positionsChange.emit(toPositions(this.grid.engine.nodes));
    }
  }
}

/** Pose les attributs {@code gs-*} lus par GridStack et enregistre la tuile auprès de la grille. */
@Directive({
  selector: '[appDashboardGridItem]',
  host: {
    '[attr.gs-id]': 'item().id',
    '[attr.gs-x]': 'item().x',
    '[attr.gs-y]': 'item().y',
    '[attr.gs-w]': 'item().w',
    '[attr.gs-h]': 'item().h',
  },
})
export class DashboardGridItemDirective implements AfterViewInit, OnDestroy {
  readonly item = input.required<DashboardItem>({ alias: 'appDashboardGridItem' });

  private readonly grid = inject(DashboardGridComponent);
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);

  ngAfterViewInit(): void {
    this.grid.register(this.el.nativeElement);
  }

  ngOnDestroy(): void {
    this.grid.unregister(this.el.nativeElement);
  }
}

export function toPositions(nodes: GridStackNode[]): GridPosition[] {
  return nodes.filter(n => n.id != null).map(n => ({ id: String(n.id), x: n.x ?? 0, y: n.y ?? 0, w: n.w ?? 1, h: n.h ?? 1 }));
}
