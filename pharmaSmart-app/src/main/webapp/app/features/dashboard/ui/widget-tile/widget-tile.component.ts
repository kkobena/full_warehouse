import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  inputBinding,
  input,
  output,
  outputBinding,
  untracked,
  viewChild,
  ViewContainerRef,
} from '@angular/core';
import { AppSplitButtonItem, ButtonComponent, SplitButtonComponent } from 'app/shared/ui';
import { LienDetailComponent } from 'app/shared/lien-detail/lien-detail.component';
import { PeriodeDetail } from 'app/shared/lien-detail/cibles-detail';
import { DashboardContext } from '../../data-access/dashboard-context';
import { DashboardItem, PeriodPreset, WidgetAvailability } from '../../models/dashboard.model';
import { PERIOD_OPTIONS, resolvePeriod } from '../../models/period';
import { findWidgetDefinition } from '../../widgets/widget-registry';
import { widgetLabel } from '../../data-access/store/dashboard.store';

/**
 * Cadre d'une tuile : titre, bouton de retrait en édition, et le composant du widget chargé à la
 * demande. Un widget refusé (droits, licence, clé inconnue) affiche un message à la place de ses
 * données, sans rien demander au serveur.
 */
@Component({
  selector: 'app-widget-tile',
  imports: [ButtonComponent, SplitButtonComponent, LienDetailComponent],
  template: `
    <div class="widget-tile" [class.card]="!frameless()" [class.data-card]="!frameless()" [class.frameless]="frameless()">
      @if ((!frameless() || editMode()) && !inModal()) {
        <div class="widget-tile-header card-header" [class.is-draggable]="editMode()">
          @if (editMode()) {
            <i class="fa-solid fa-up-down-left-right widget-tile-drag" aria-hidden="true"></i>
          }
          <h5 class="widget-tile-title card-title">{{ title() }}</h5>
          @if (ownPeriod(); as period) {
            <span class="widget-tile-period" title="Période propre à cette tuile">{{ period }}</span>
          }
          @if (editMode()) {
            <app-split-button
              icon="fa-solid fa-gear"
              size="small"
              severity="secondary"
              [outlined]="true"
              menuAriaLabel="Actions de la tuile"
              [items]="menuItems()"
              (clicked)="openSettings.emit()"
            />
          } @else if (availability() === 'OK' && !frameless()) {
            @if (definition()?.detail; as cible) {
              <app-lien-detail [cible]="cible" [periode]="periodeDetail()" [compact]="true" />
            }
            <app-button
              icon="fa-solid fa-expand"
              [iconOnly]="true"
              [text]="true"
              size="small"
              severity="secondary"
              ariaLabel="Agrandir"
              (clicked)="expand.emit(false)"
            />
          }
        </div>
      }
      <div class="widget-tile-body">
        @switch (availability()) {
          @case ('OK') {
            <ng-container #host />
          }
          @case ('NON_AUTORISE') {
            <div class="widget-tile-state">
              <i class="fa-solid fa-lock" aria-hidden="true"></i>
              <span>Tuile non autorisée pour votre profil</span>
            </div>
          }
          @case ('NON_SOUSCRIT') {
            <div class="widget-tile-state">
              <i class="fa-solid fa-lock" aria-hidden="true"></i>
              <span>Non inclus dans votre abonnement</span>
            </div>
          }
          @default {
            <div class="widget-tile-state">
              <i class="fa-solid fa-circle-question" aria-hidden="true"></i>
              <span>Tuile indisponible{{ editMode() ? ' — retirez-la du tableau de bord' : '' }}</span>
            </div>
          }
        }
      </div>
    </div>
  `,
  styleUrl: './widget-tile.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WidgetTileComponent {
  readonly item = input.required<DashboardItem>();
  readonly editMode = input(false);
  readonly availability = input.required<WidgetAvailability>();
  /** Affichée dans la fenêtre « Agrandir », qui porte déjà le titre : ni en-tête, ni cadre. */
  readonly inModal = input(false);

  readonly remove = output();
  readonly openSettings = output();
  readonly duplicate = output();
  /** `true` : ouvrir en tableau (« Voir les données »), sinon dans la visualisation de la tuile. */
  readonly expand = output<boolean>();
  readonly paramsChange = output<Record<string, string>>();

  protected readonly definition = computed(() => findWidgetDefinition(this.item().widgetKey));
  protected readonly title = computed(() => widgetLabel(this.item()));
  protected readonly frameless = computed(() => this.definition()?.frameless === true && this.availability() === 'OK');
  protected readonly ownPeriod = computed(() => {
    const own = this.item().params?.['periode'];
    return own ? PERIOD_OPTIONS.find(o => o.value === own)?.label : undefined;
  });

  /** Période de la tuile (la sienne, sinon celle du tableau de bord), transmise à l'écran de détail. */
  protected readonly periodeDetail = computed<PeriodeDetail | null>(() => {
    if (!this.definition()?.data?.usesPeriod) {
      return null;
    }
    const propre = this.item().params?.['periode'] as PeriodPreset | undefined;
    const plage = propre ? resolvePeriod(propre) : this.context?.range();
    return plage ? { du: plage.start, au: plage.end } : null;
  });

  protected readonly menuItems = computed<AppSplitButtonItem[]>(() => {
    const data = this.availability() === 'OK' && this.definition()?.data;
    return [
      { label: 'Dupliquer', icon: 'fa-solid fa-copy', command: () => this.duplicate.emit() },
      ...(data ? [{ label: 'Agrandir', icon: 'fa-solid fa-expand', command: () => this.expand.emit(false) }] : []),
      ...(data && data.visualizations.includes('TABLE')
        ? [{ label: 'Voir les données', icon: 'fa-solid fa-table', command: () => this.expand.emit(true) }]
        : []),
      { label: 'Retirer', icon: 'fa-solid fa-trash', separatorBefore: true, command: () => this.remove.emit() },
    ];
  });

  private readonly host = viewChild('host', { read: ViewContainerRef });
  /** Absent hors d'un tableau de bord (aperçu) : le lien part alors sans période. */
  private readonly context = inject(DashboardContext, { optional: true });

  constructor() {
    // Recrée le widget quand son emplacement apparaît ; item et editMode lui parviennent par liaison
    effect(() => {
      const host = this.host();
      const definition = this.definition();
      if (!host || !definition) {
        return;
      }
      untracked(() => {
        definition.loadComponent().then(type => {
          if (this.host() !== host) {
            return;
          }
          host.clear();
          host.createComponent(type, {
            bindings: [
              inputBinding('item', this.item),
              inputBinding('editMode', this.editMode),
              outputBinding<Record<string, string>>('paramsChange', params => this.paramsChange.emit(params)),
            ],
          });
        });
      });
    });
  }
}
