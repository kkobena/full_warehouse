import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output } from '@angular/core';
import { Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { rxResource } from '@angular/core/rxjs-interop';
import { NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import { ChartComponent } from 'app/shared/chart/chart.component';
import { ButtonComponent, DataTableComponent, SkeletonComponent } from 'app/shared/ui';
import { DashboardItem, PeriodPreset, VizType, WidgetComponent } from '../../models/dashboard.model';
import {
  ecartPct,
  evolutionPct,
  formatCell,
  formatEvolution,
  formatKpiValue,
  formatSecondaryValue,
  isEmpty,
  kpiAlert,
  kpiDetailHtml,
  partsEnPourcentage,
  toSeries,
  toTable,
} from '../../models/widget-data';
import { resolvePeriod } from '../../models/period';
import { buildChart, couleursSeries } from '../../models/chart-config';
import { findWidgetDefinition } from '../widget-registry';
import { DashboardContext } from '../../data-access/dashboard-context';
import { DashboardWidgetApiService } from '../../data-access/services/dashboard-widget-api.service';
import { ThemeService } from 'app/core/theme/theme.service';
import { AbilityService } from 'app/core/auth/ability.service';
import { AccountService } from 'app/core/auth/account.service';
import { Authority } from 'app/config/authority.constants';
import { CHAMP_LIEN, DestinationLigne, destinationDeLigne, LienLigne } from '../../models/lien-ligne';
import { errorMessage } from '../../data-access/error-message';
import { currencySymbol } from 'app/shared/utils/format-utils';

/** Rafraîchissement automatique d'une photographie lente (stock, encours) : au plus tous les quarts d'heure. */
const RYTHME_LENT_MS = 15 * 60 * 1000;

/**
 * Widget de données générique : charge `/api/dashboard-widgets/{key}` pour la période du
 * dashboard et l'affiche dans la visualisation choisie (indicateur, courbe, barres, camembert,
 * tableau). Recharge quand la période change ou que le dashboard se rafraîchit.
 */
@Component({
  selector: 'app-data-widget',
  imports: [ChartComponent, SkeletonComponent, ButtonComponent, DataTableComponent, NgbTooltip],
  templateUrl: './data-widget.component.html',
  styleUrl: './data-widget.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DataWidgetComponent implements WidgetComponent {
  readonly item = input.required<DashboardItem>();
  readonly editMode = input(false);
  readonly paramsChange = output<Record<string, string>>();

  private readonly context = inject(DashboardContext);
  private readonly api = inject(DashboardWidgetApiService);
  private readonly themeService = inject(ThemeService);
  private readonly router = inject(Router);
  private readonly ability = inject(AbilityService);
  private readonly account = inject(AccountService);
  /** Rafraîchissement lent : moment du dernier chargement, et rafraîchissements manuel / automatique retenus. */
  private chargementLentA = Date.now();
  private tickLentRetenu = 0;
  private tickManuelVu = 0;

  private readonly spec = computed(() => findWidgetDefinition(this.item().widgetKey)?.data);

  protected readonly viz = computed<VizType>(() => {
    const spec = this.spec();
    const chosen = this.item().params?.['viz'] as VizType | undefined;
    return chosen && spec?.visualizations.includes(chosen) ? chosen : (spec?.defaultViz ?? 'TABLE');
  });

  /** Preset actif : celui de la tuile si elle en a un, sinon celui du tableau de bord. */
  private readonly activePreset = computed<PeriodPreset>(() => {
    const own = this.item().params?.['periode'] as PeriodPreset | undefined;
    return own ?? this.context.period();
  });

  /** Période propre à la tuile si elle en a une, sinon celle du tableau de bord. */
  private readonly range = computed(() => resolvePeriod(this.activePreset()));

  /**
   * Rechargement : à chaque rafraîchissement pour une tuile ordinaire ; au plus tous les quarts d'heure pour une
   * photographie lente, sauf « Actualiser ».
   */
  private readonly tickEffectif = computed(() => {
    const tick = this.context.tick();
    const manuel = this.context.tickManuel();
    if (!this.spec()?.rafraichissementLent) {
      return tick;
    }
    if (manuel !== this.tickManuelVu || Date.now() - this.chargementLentA >= RYTHME_LENT_MS) {
      this.tickManuelVu = manuel;
      this.chargementLentA = Date.now();
      this.tickLentRetenu = tick;
    }
    return this.tickLentRetenu;
  });

  /** Paramètres envoyés au serveur : ceux de la tuile, et la comparaison choisie pour une tuile datée. */
  private readonly parametresServeur = computed<Record<string, string>>(() => {
    const params = this.item().params ?? {};
    const comparaison = this.context.comparaison();
    return this.spec()?.usesPeriod && comparaison !== 'AUTO' ? { ...params, comparaison } : params;
  });

  protected readonly resource = rxResource({
    params: () => ({
      key: this.item().widgetKey,
      range: this.spec()?.usesPeriod ? this.range() : null,
      params: this.parametresServeur(),
      tick: this.tickEffectif(),
    }),
    stream: ({ params }) => this.api.load(params.key, params.range, params.params),
  });

  protected readonly data = computed(() => (this.resource.hasValue() ? this.resource.value() : null));
  protected readonly empty = computed(() => {
    const data = this.data();
    return data != null && isEmpty(data);
  });
  protected readonly emptyLabel = computed(() =>
    this.estBonneNouvelle() || !this.spec()?.usesPeriod ? 'Rien à signaler' : 'Aucune donnée sur la période',
  );
  protected readonly error = computed(() => {
    const err = this.resource.error();
    return err ? errorMessage(err as HttpErrorResponse, 'Impossible de charger ce widget.') : null;
  });

  protected readonly kpi = computed(() => {
    const data = this.data();
    if (data?.kind !== 'KPI') {
      return null;
    }
    this.themeService.theme(); // dépendance : les couleurs de la répartition suivent le thème
    const pct = evolutionPct(data);
    const couleurs = couleursSeries();
    return {
      data,
      value: formatKpiValue(data.value, data.unit),
      pct,
      pctLabel: pct == null ? null : formatEvolution(pct),
      /** Pas d'évolution calculable (officine fermée, rien à comparer) : la référence datée reste affichée. */
      referenceSeule: pct == null && data.previousLabel ? data.previousLabel : null,
      /** Comparaisons supplémentaires ; sans valeur de référence, la ligne dit seulement à quoi on compare. */
      comparaisons: (data.comparaisons ?? []).map(c => {
        const ecart = ecartPct(data.value, c.valeur);
        return {
          libelle: c.libelle,
          pct: ecart,
          pctLabel: ecart == null ? null : formatEvolution(ecart),
          classe: this.classeEvolution(ecart),
        };
      }),
      parts: partsEnPourcentage(data.repartition, data.unit).map((p, i) => ({ ...p, couleur: couleurs[i % couleurs.length] })),
      /** Secondaires, chacune avec son évolution contre la période comparée quand le serveur la fournit. */
      secondaires: (data.secondary ?? []).map(s => {
        const ecart = ecartPct(s.value, s.previousValue);
        return { s, pct: ecart, pctLabel: ecart == null ? null : formatEvolution(ecart), classe: this.classeEvolution(ecart) };
      }),
      alert: kpiAlert(data.value, this.item().params),
    };
  });

  /** Couleur de l'évolution selon le sens favorable de la tuile : une hausse des annulations est défavorable. */
  protected readonly evolutionClass = computed(() => this.classeEvolution(this.kpi()?.pct ?? null));

  /** Totaux en bande au-dessus du tableau (réapprovisionnement : ruptures, stock critique…). */
  protected readonly compteurs = computed(() => {
    const data = this.data();
    return data?.kind === 'TABLE' ? (data.compteurs ?? []) : [];
  });

  protected readonly table = computed(() => {
    const data = this.data();
    return data && this.viz() === 'TABLE' ? toTable(data) : null;
  });

  protected readonly chart = computed(() => {
    this.themeService.theme(); // dépendance : reconstruit le graphique à chaque changement de thème
    const data = this.data();
    const viz = this.viz();
    if (!data || viz === 'TABLE' || viz === 'KPI') {
      return null;
    }
    const series = toSeries(data, this.spec()?.chartColumns);
    if (!series) return null;
    return buildChart(viz, series);
  });

  protected readonly footer = computed(() => {
    const data = this.data();
    return data && data.kind !== 'KPI' ? data.footer : null;
  });

  protected readonly tooltip = computed(() => this.spec()?.tooltip ?? null);

  protected readonly formatCell = formatCell;
  protected readonly formatKpiValue = formatKpiValue;

  /** La barre est une image pour les lecteurs d'écran : son libellé en donne toutes les parts. */
  protected libelleRepartition(parts: readonly { libelle: string; pctLabel: string }[]): string {
    return 'Répartition : ' + parts.map(p => `${p.libelle} ${p.pctLabel}`).join(', ');
  }

  /**
   * Couleur d'une évolution : vert en hausse, rouge en baisse — y compris sur une tuile « neutre » (achats), pour que
   * le signe se lise partout de la même façon. Seules les tuiles où la baisse est la bonne nouvelle (annulations,
   * péremptions, encours) inversent les couleurs.
   */
  private classeEvolution(pct: number | null): string {
    const sens = this.spec()?.sensFavorable ?? 'HAUSSE';
    if (pct == null) return 'kpi-evolution';
    if (pct === 0) return 'kpi-evolution is-neutre';
    return `kpi-evolution ${pct > 0 === (sens !== 'BAISSE') ? 'is-favorable' : 'is-defavorable'}`;
  }
  protected readonly formatSecondaryValue = formatSecondaryValue;
  protected readonly kpiDetailHtml = kpiDetailHtml;

  constructor() {
    // Fraîcheur du tableau de bord : chaque chargement réussi la met à jour
    effect(() => {
      if (this.resource.hasValue() && !this.resource.isLoading()) {
        this.context.noterChargement();
      }
    });
  }

  /** Tuile d'alerte vide : bonne nouvelle, en vert. Tuile d'activité vide : neutre. */
  protected estBonneNouvelle(): boolean {
    return this.spec()?.alerte === true;
  }

  /** HT ou TTC, affiché avec la devise d'un indicateur ; null si la base n'a pas de sens pour la tuile. */
  protected baseMontant(): 'HT' | 'TTC' | null {
    return this.spec()?.base ?? null;
  }

  /** En-tête de colonne : un montant porte la devise, si l'en-tête ne la dit pas déjà. */
  protected enTete(col: { header: string; type: string }): string {
    const devise = currencySymbol();
    return col.type === 'amount' && devise && !col.header.includes(devise) ? `${col.header} (${devise})` : col.header;
  }

  /** L'écran qu'ouvre une ligne, si elle en a un et que l'utilisateur peut l'ouvrir ; jamais dans l'éditeur. */
  protected destinationDe(row: Record<string, unknown>): DestinationLigne | null {
    if (this.editMode()) {
      return null;
    }
    const destination = destinationDeLigne(row[CHAMP_LIEN] as LienLigne | undefined);
    if (!destination) {
      return null;
    }
    const autorise =
      this.account.hasAnyAuthority(Authority.ADMIN) || destination.droits.every(droit => this.ability.can(droit.action, droit.sujet));
    return autorise ? destination : null;
  }

  protected ouvrirLigne(row: Record<string, unknown>): void {
    const destination = this.destinationDe(row);
    if (destination) {
      this.router.navigate(destination.commandes, { queryParams: destination.queryParams });
    }
  }

  protected isNumeric(type: string): boolean {
    return type === 'number' || type === 'amount' || type === 'percent' || type === 'ecart';
  }

  /** Pastille d'un niveau de priorité ; un libellé inconnu garde la pastille neutre. */
  protected classePriorite(valeur: unknown): string {
    switch (typeof valeur === 'string' ? valeur.toLowerCase() : '') {
      case 'urgent':
        return 'pastille-priorite is-urgent';
      case 'important':
        return 'pastille-priorite is-important';
      default:
        return 'pastille-priorite';
    }
  }

  /**
   * Un écart non nul se voit, et son sens aussi : un manquant (négatif) en rouge, un excédent (positif) en orange.
   * Le signe reste écrit (« −6 300 », « +2 000 ») : la couleur n'est pas seule à porter le sens.
   */
  protected classeEcart(valeur: unknown, type: string): string | null {
    if (type !== 'ecart' || valeur == null || valeur === '' || Number(valeur) === 0) {
      return null;
    }
    return Number(valeur) < 0 ? 'ecart-manquant' : 'ecart-excedent';
  }
}
