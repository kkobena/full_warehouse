import { ExportButtonComponent } from '../../../../shared/ui/export-button/export-button.component';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { AlertesOfficineService } from 'app/shared/alertes/alertes-officine.service';
import { BlobDownloadService } from 'app/shared/services/blob-download.service';
import { ButtonComponent, CheckboxComponent, ModalComponent, RadioComponent } from 'app/shared/ui';
import { DashboardContext } from '../../data-access/dashboard-context';
import { DashboardLayoutApiService } from '../../data-access/services/dashboard-layout-api.service';
import { DashboardItem, FormatExportAccueil, PeriodPreset, RequeteRapportAccueil, TuileRapportAccueil } from '../../models/dashboard.model';
import { resolvePeriod } from '../../models/period';
import { lireVisualisation } from '../../models/widget-data';
import { findWidgetDefinition } from '../../widgets/widget-registry';

const TITRE_SECTION = 'titre-section';
const NOTE = 'note';
const BANDEAU_ALERTES = 'bandeau-alertes';
const CLE_SELECTION = 'accueil-export-selection:';
/** Le format se retient pour tous les accueils : c'est une habitude de l'utilisateur, pas un réglage de l'accueil. */
const CLE_FORMAT = 'accueil-export-format';

/** Une tuile proposée à l'export, et ce que le serveur doit savoir pour l'imprimer comme l'écran. */
interface TuileExportable {
  id: string;
  titre: string;
  item: DashboardItem;
}

/** Les tuiles d'une section de l'accueil ; `titre` null avant le premier titre de section. */
interface GroupeExportable {
  titre: string | null;
  tuiles: TuileExportable[];
}

function lireDerniereSelection(accueilId: number): ReadonlySet<string> | null {
  try {
    const enregistree = localStorage.getItem(`${CLE_SELECTION}${accueilId}`);
    if (enregistree) {
      const ids = JSON.parse(enregistree) as unknown;
      return Array.isArray(ids) ? new Set(ids as string[]) : null;
    }
  } catch {
    // Stockage indisponible ou sélection illisible : tout sera coché
  }
  return null;
}

function enregistrerSelection(accueilId: number, selection: ReadonlySet<string>): void {
  try {
    localStorage.setItem(`${CLE_SELECTION}${accueilId}`, JSON.stringify([...selection]));
  } catch {
    // Stockage indisponible : la sélection ne sera pas retenue
  }
}

function lireDernierFormat(): FormatExportAccueil {
  try {
    return localStorage.getItem(CLE_FORMAT) === 'xlsx' ? 'xlsx' : 'pdf';
  } catch {
    // Stockage indisponible : le PDF, comme avant le choix du format
    return 'pdf';
  }
}

function enregistrerFormat(format: FormatExportAccueil): void {
  try {
    localStorage.setItem(CLE_FORMAT, format);
  } catch {
    // Stockage indisponible : le format ne sera pas retenu
  }
}

/** Ordre de lecture de la grille : par ligne, puis par colonne ; celui du rapport. */
function ordreDeLaGrille(a: DashboardItem, b: DashboardItem): number {
  return a.y - b.y || a.x - b.x;
}

/**
 * Bouton « Exporter » de l'accueil, sur le modèle de celui du pilotage (`app-export-rapport`) : choix des tuiles,
 * groupées par section, et du format — un rapport PDF, ou un classeur Excel (une synthèse des chiffres clés, une
 * feuille par tableau). La sélection est mémorisée par accueil ; sans elle, tout est coché.
 */
@Component({
  selector: 'app-export-accueil',
  imports: [ExportButtonComponent, FormsModule, ButtonComponent, CheckboxComponent, ModalComponent, RadioComponent],
  template: `
    @if (exportables().length) {
      <app-export-button (exporter)="ouvrir()" size="small" />
    }
    <app-modal #fenetre [hasFooter]="true" header="Exporter l'accueil" icon="fa-solid fa-file-export" size="lg">
      <div class="format-export d-flex align-items-center gap-3 mb-3">
        <span class="text-muted small">Format :</span>
        <app-radio [(ngModel)]="format" [inline]="true" [value]="'pdf'" label="PDF" name="format-export-accueil" />
        <app-radio [(ngModel)]="format" [inline]="true" [value]="'xlsx'" label="Excel" name="format-export-accueil" />
        <span class="text-muted small">{{
          format() === 'xlsx' ? 'Une synthèse des chiffres clés, une feuille par tableau' : 'Le rapport mis en page, graphiques compris'
        }}</span>
      </div>
      <div class="d-flex align-items-center justify-content-between border-bottom pb-2 mb-3">
        <span class="text-muted small">Tuiles à inclure sur la période de la barre :</span>
        <app-checkbox (ngModelChange)="basculerTout($event)" [ngModel]="toutCoche()" label="Tout sélectionner" />
      </div>
      <div class="tuiles-liste">
        @for (groupe of groupes(); track $index) {
          @if (groupe.titre) {
            <h3 class="h6 mt-3 mb-2 text-body-secondary">{{ groupe.titre }}</h3>
          }
          @for (tuile of groupe.tuiles; track tuile.id) {
            <app-checkbox (ngModelChange)="basculer(tuile.id, $event)" [label]="tuile.titre" [ngModel]="selection().has(tuile.id)" />
          }
        }
      </div>
      <ng-container ngProjectAs="[footer]">
        <app-button (clicked)="fenetre.dismiss()" [text]="true" label="Annuler" severity="secondary" />
        <app-button
          (clicked)="imprimer()"
          [disabled]="!selection().size"
          [loading]="enCours()"
          icon="fa-solid fa-download"
          label="Exporter"
        />
      </ng-container>
    </app-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExportAccueilComponent {
  readonly accueilId = input.required<number>();
  /** Tuiles affichées, celles que l'utilisateur a le droit de voir. */
  readonly items = input.required<DashboardItem[]>();

  /** Les tuiles par section, dans l'ordre de la grille ; un titre de section n'est pas une case. */
  protected readonly groupes = computed<GroupeExportable[]>(() => {
    const groupes: GroupeExportable[] = [{ titre: null, tuiles: [] }];
    for (const item of [...this.items()].sort(ordreDeLaGrille)) {
      if (item.widgetKey === TITRE_SECTION) {
        groupes.push({ titre: item.params?.['text'] || 'Section', tuiles: [] });
        continue;
      }
      const definition = findWidgetDefinition(item.widgetKey);
      const exportable =
        !!definition?.data || item.widgetKey === BANDEAU_ALERTES || (item.widgetKey === NOTE && !!item.params?.['text']?.trim());
      if (definition && exportable) {
        groupes[groupes.length - 1].tuiles.push({ id: item.id, titre: item.title || definition.label, item });
      }
    }
    return groupes.filter(groupe => groupe.tuiles.length > 0);
  });

  protected readonly exportables = computed(() => this.groupes().flatMap(groupe => groupe.tuiles));
  protected readonly selection = signal<ReadonlySet<string>>(new Set());
  protected readonly format = signal<FormatExportAccueil>('pdf');
  protected readonly enCours = signal(false);

  protected readonly toutCoche = computed(() => {
    const exportables = this.exportables();
    return exportables.length > 0 && exportables.every(tuile => this.selection().has(tuile.id));
  });

  private readonly api = inject(DashboardLayoutApiService);
  private readonly context = inject(DashboardContext);
  private readonly alertes = inject(AlertesOfficineService);
  private readonly telechargement = inject(BlobDownloadService);
  private readonly fenetre = viewChild.required<ModalComponent>('fenetre');

  protected ouvrir(): void {
    const ids = this.exportables().map(tuile => tuile.id);
    const derniere = [...(lireDerniereSelection(this.accueilId()) ?? [])].filter(id => ids.includes(id));
    // Un accueil se lit en entier : sans sélection retenue (ou si elle ne vaut plus rien), tout est coché
    this.selection.set(new Set(derniere.length > 0 ? derniere : ids));
    this.format.set(lireDernierFormat());
    this.fenetre()
      .open()
      .catch((): void => undefined);
  }

  protected basculer(id: string, coche: boolean): void {
    const selection = new Set(this.selection());
    if (coche) {
      selection.add(id);
    } else {
      selection.delete(id);
    }
    this.selection.set(selection);
  }

  protected basculerTout(coche: boolean): void {
    this.selection.set(coche ? new Set(this.exportables().map(tuile => tuile.id)) : new Set());
  }

  /** Dans l'ordre de la grille, quel que soit l'ordre des clics. */
  protected imprimer(): void {
    const tuiles = this.exportables().filter(tuile => this.selection().has(tuile.id));
    const { start, end } = this.context.range();
    const demande: RequeteRapportAccueil = {
      du: start,
      au: end,
      comparaison: this.context.comparaison(),
      tuiles: tuiles.map(tuile => this.decrire(tuile)),
      alertes: tuiles.some(tuile => tuile.item.widgetKey === BANDEAU_ALERTES)
        ? this.alertes.alertesATraiter().map(alerte => ({
            libelle: alerte.libelle,
            nombre: alerte.nombre,
            gravite: alerte.gravite,
            contexte: alerte.contexte,
          }))
        : null,
    };
    const format = this.format();
    enregistrerSelection(this.accueilId(), this.selection());
    enregistrerFormat(format);
    this.telechargement.downloadFromObservable(
      this.api.imprimerRapport(this.accueilId(), demande, format),
      `accueil-${start}-${end}`,
      format === 'xlsx' ? 'excel' : 'pdf',
      () => this.enCours.set(true),
      () => {
        this.enCours.set(false);
        this.fenetre().close();
      },
    );
  }

  /** Ce que seul l'écran sait d'une tuile : comme `app-data-widget`, période propre de la tuile comprise. */
  private decrire(tuile: TuileExportable): TuileRapportAccueil {
    const spec = findWidgetDefinition(tuile.item.widgetKey)?.data;
    const periode = spec?.usesPeriod
      ? resolvePeriod((tuile.item.params?.['periode'] as PeriodPreset | undefined) ?? this.context.period())
      : null;
    return {
      id: tuile.id,
      titre: tuile.titre,
      visualisation: spec ? lireVisualisation(tuile.item, spec) : null,
      du: periode?.start ?? null,
      au: periode?.end ?? null,
      sensFavorable: spec?.sensFavorable ?? null,
      colonnesGraphe: spec?.chartColumns ?? null,
    };
  }
}
