import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { VenteByTypeRecord, VenteModePaimentRecord, VenteRecord, VenteRecordWrapper } from '../../shared/model/vente-record.model';
import { ProductStatRecord } from '../../shared/model/produit-record.model';
import { AchatRecord } from '../../shared/model/achat-record.model';
import { CaPeriodeFilter } from '../../shared/model/enumerations/ca-periode-filter.model';
import { TOPS } from '../../shared/constants/pagination.constants';
import { DashboardService } from '../dashboard.service';
import { ProduitStatService } from '../../entities/produit/stat/produit-stat.service';
import { TypeCa } from '../../shared/model/enumerations/type-ca.model';
import { OrderBy } from '../../shared/model/enumerations/type-vente.model';
import { catchError, forkJoin, interval, map, Observable, of } from 'rxjs';
import { HttpResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { TiersPayantService } from '../../entities/tiers-payant/tierspayant.service';
import { TiersPayantAchat } from '../../entities/tiers-payant/model/tiers-payant-achat.model';
import { ChartComponent } from 'app/shared/chart/chart.component';
import { CardComponent, DataTableComponent, KpiItemComponent, KpiStripComponent, SelectComponent } from 'app/shared/ui';
import { backgroundColor, hoverBackgroundColor, surfaceBorder, textColor, textColorSecondary } from '../../shared/chart-color-helper';
import { ToggleStateService } from './toggle-state.service';
import { RouterModule } from '@angular/router';
import { AlertBadgeService } from '../../shared/services/alert-badge.service';
import { BandeauAlertesWidgetComponent } from '../../features/dashboard/widgets/bandeau-alertes/bandeau-alertes-widget.component';
import { AbilityService } from 'app/core/auth/ability.service';
import { AccountService } from 'app/core/auth/account.service';
import { Authority } from 'app/config/authority.constants';
import { NavAbilityAction } from 'app/shared/model/nav-item.model';
import { LienDetailComponent } from 'app/shared/lien-detail/lien-detail.component';
import { ChoixAccueilComponent } from '../../features/dashboard/ui/choix-accueil/choix-accueil.component';
import { PeriodeDetail } from 'app/shared/lien-detail/cibles-detail';
// Report services
import { StockValuationReportService } from '../../entities/reports/services/stock-valuation-report.service';
import { TiersPayantReportService } from '../../entities/reports/services/tiers-payant-report.service';
import { SupplierPerformanceReportService } from '../../entities/reports/services/supplier-performance-report.service';
// Report models
import { IStockValuationSummary, ISupplierPurchase, ITiersPayantCreancesSummary } from '../../shared/model/report';
// Différés & Facturation
import { DiffereApiService } from '../../features/differes/data-access/services/differe-api.service';
import { IDiffereSummary } from '../../features/differes/data-access/models';
import { FactureApiService } from '../../features/facturation/data-access/services/facture-api.service';
import { IFacturationKpi } from '../../features/facturation/data-access/models';
import dayjs from 'dayjs';
import { calculerReference, formaterBornes, PeriodeAccueil, ReferencePeriode } from './periode-accueil';
import { PillSelectorComponent } from 'app/shared/ui/pill-selector/pill-selector.component';
import { DataWidgetComponent } from '../../features/dashboard/widgets/data-widget/data-widget.component';
import { DashboardContext } from '../../features/dashboard/data-access/dashboard-context';
import { DashboardWidgetApiService } from '../../features/dashboard/data-access/services/dashboard-widget-api.service';
import { DashboardItem } from '../../features/dashboard/models/dashboard.model';

interface TopSelection {
  label: string;
  value: number;
}

interface PeriodOption {
  label: string;
  value: PeriodeAccueil;
  icon: string;
}

type TriTopVentes = 'montant' | 'quantite';

/** Widget de la grille posé dans une carte de l'accueil : seule sa clé compte. */
function widgetAccueil(widgetKey: string): DashboardItem {
  return { id: `accueil-${widgetKey}`, x: 0, y: 0, w: 6, h: 5, widgetKey };
}

/** Rafraîchissement des chiffres de la période. */
const RAFRAICHISSEMENT_PERIODE_MS = 120_000;
/** Encours, stock et qualité fournisseurs : ils ne bougent pas à la minute. */
const RAFRAICHISSEMENT_SYNTHESES_MS = 900_000;

@Component({
  selector: 'app-home-base',
  imports: [
    CardComponent,
    KpiItemComponent,
    KpiStripComponent,
    PillSelectorComponent,
    CommonModule,
    FormsModule,
    RouterModule,
    DataTableComponent,
    ChartComponent,
    SelectComponent,
    DataWidgetComponent,
    LienDetailComponent,
    ChoixAccueilComponent,
    BandeauAlertesWidgetComponent,
  ],
  // Les widgets posés sur l'accueil lisent leur période et leur rafraîchissement dans ce contexte.
  providers: [DashboardContext],
  templateUrl: './home-base.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './home-base.component.scss',
})
export class HomeBaseComponent implements OnInit {
  protected readonly tops: TopSelection[] = TOPS;

  // Alert counters — via AlertBadgeService (signaux)
  protected readonly alertBadgeService = inject(AlertBadgeService);
  /**
   * Bandeau d'alertes du pilotage en tuiles, en tête de l'accueil classique : mêmes cartes, mêmes groupes, même
   * « Tout voir ». Hors grille, seule sa clé compte (voir `widgetAccueil`).
   */
  protected readonly bandeauAlertes = widgetAccueil('bandeau-alertes');

  protected readonly periodeOptions: PeriodOption[] = [
    { label: 'Auj.', value: 'jour', icon: 'pi pi-sun' },
    { label: 'Hier', value: 'hier', icon: 'pi pi-history' },
    { label: 'Semaine', value: 'semaine', icon: 'pi pi-calendar' },
    { label: 'Mois', value: 'mois', icon: 'pi pi-calendar-plus' },
    { label: 'Année', value: 'annee', icon: 'pi pi-chart-line' },
  ];
  protected readonly graphOptions = [
    { label: 'Vue Tabulaire', value: false, icon: 'pi pi-table' },
    { label: 'Vue Graphique', value: true, icon: 'pi pi-chart-bar' },
  ];
  protected activePeriode = signal<PeriodeAccueil>('jour');
  protected readonly isLoading = computed(() => this.chargementPeriode() || this.chargementSyntheses());
  protected lastUpdate = signal<Date | null>(null);
  /** Sources qui n'ont pas répondu au dernier chargement : leurs chiffres sont ceux d'avant. */
  protected readonly sourcesEnEchec = computed(() => [...this.echecsPeriode(), ...this.echecsSyntheses()]);
  protected readonly triTopOptions = [
    { label: 'Valeur', value: 'montant', icon: 'pi pi-dollar' },
    { label: 'Quantité', value: 'quantite', icon: 'pi pi-sort-amount-down' },
  ];
  /** Meilleures ventes : une seule carte, triée en valeur ou en quantité. */
  protected readonly triTopVentes = signal<TriTopVentes>('montant');
  protected readonly topVentes = signal<ProductStatRecord[]>([]);
  protected readonly totauxTopVentes = computed(() => ({
    quantite: this.topVentes().reduce((somme, p) => somme + p.quantitySold, 0),
    montant: this.topVentes().reduce((somme, p) => somme + p.montantHt, 0),
  }));
  protected readonly TOP_MAX_VENTES = signal<TopSelection | undefined>(undefined);
  protected readonly topVentesChartData = signal<any | undefined>(undefined);
  protected readonly topVentesChartOptions = signal<any | undefined>(undefined);
  /** Date du jour, pour dater les encours que le sélecteur de période ne déplace pas. */
  protected readonly aujourdhui = new Date();
  // ─── State ──────────────────────────────────────────────────────
  protected readonly venteRecord = signal<VenteRecord | null>(null);
  protected readonly canceled = signal<VenteRecord | null>(null);
  protected readonly achatRecord = signal<AchatRecord | null>(null);
  /** Ventes ordonnancées (tiers payant) de la période. */
  protected readonly assurance = signal<VenteRecord | null>(null);
  /** Ventes dépôt : un transfert vers un dépositaire, hors chiffre d'affaires déclaré. */
  protected readonly venteDepot = signal<VenteRecord | null>(null);
  protected readonly vno = signal<VenteRecord | null>(null);
  protected readonly venteModePaiments = signal<VenteModePaimentRecord[]>([]);
  protected readonly TOP_MAX_TP = signal<TopSelection | undefined>(undefined);
  protected readonly tiersPayantAchat = signal<TiersPayantAchat[]>([]);
  // ─── KPI P1 ─────────────────────────────────────────────────────
  /** Ventes de la fenêtre précédente : sert uniquement l'évolution du CA. */
  protected readonly ventePrecedente = signal<VenteRecord | null>(null);
  /** Période à laquelle le CA est comparé, avec son libellé daté. */
  protected readonly referenceCa = signal<ReferencePeriode | null>(null);
  /**
   * Libellé de la comparaison, toujours daté : « vs mar. 24 nov. à 10 h 05 ». Si la référence n'a
   * aucune vente (officine fermée ce jour-là), il le dit au lieu de faire disparaître la flèche.
   */
  protected readonly libelleReference = computed<string | null>(() => {
    const reference = this.referenceCa();
    const precedent = this.ventePrecedente();
    if (!reference || !precedent) {
      return null;
    }
    if ((precedent.saleCount ?? 0) === 0) {
      return `aucune vente ${reference.unJour ? 'le' : 'du'} ${reference.designation}`;
    }
    return `vs ${reference.designation}`;
  });

  protected readonly stockValuationSummary = signal<IStockValuationSummary | null>(null);
  protected creancesSummary: ITiersPayantCreancesSummary[] = [];
  protected readonly totalCreances = signal(0);
  protected readonly creancesPlusDe90j = signal(0);
  // ─── KPI P2 ─────────────────────────────────────────────────────
  protected readonly differeSummary = signal<IDiffereSummary | null>(null);
  protected readonly facturationKpi = signal<IFacturationKpi | null>(null);
  // ─── Fournisseurs P3 ────────────────────────────────────────────
  /**
   * Achats de la période affichée, classés par le serveur.
   *
   * Ce bloc offrait un sélecteur 30 j / 12 mois qui lui était propre — les deux seules fenêtres
   * que porte `mv_supplier_performance`. Classement et montants suivent désormais la période du
   * tableau de bord, calculés en direct sur les commandes.
   */
  protected readonly topFournisseurs = signal<ISupplierPurchase[]>([]);
  protected readonly TOP_MAX_FOURNISSEUR = signal<TopSelection | undefined>(undefined);
  protected readonly fournisseurChartData = signal<any | undefined>(undefined);
  protected readonly fournisseurChartOptions = signal<any | undefined>(undefined);
  // ─── Charts ──────────────────────────────────────────────────────
  protected readonly toggleStateService = inject(ToggleStateService);
  protected readonly showGraphs = signal(false);
  protected readonly modePaimentChartData = signal<any | undefined>(undefined);
  protected readonly modePaimentChartOptions = signal<any | undefined>(undefined);
  protected readonly tiersPayantChartData = signal<any | undefined>(undefined);
  protected readonly tiersPayantChartOptions = signal<any | undefined>(undefined);
  /** Bandeau : seulement ce qui demande une action ; l'activité se consulte dans le panneau. */

  /** Le classement des fournisseurs reste ici ; qualité et délais se lisent dans le rapport partenaires. */
  protected readonly peutVoirQualiteFournisseurs = computed(() => this.peutOuvrir('rapport-partners'));
  /** Période affichée, transmise aux écrans de détail (liens « Détail » des cartes). */
  protected readonly periodeDetail = computed<PeriodeDetail>(() => {
    const { fromDate, toDate } = formaterBornes(this.activePeriode(), dayjs());
    return { du: fromDate, au: toDate };
  });

  /** Panier moyen de la période : CA net ÷ nombre de ventes. */
  protected readonly panierMoyen = computed(() => {
    const vente = this.venteRecord();
    const ventes = vente?.saleCount ?? 0;
    return ventes > 0 ? (vente?.netAmount ?? 0) / ventes : 0;
  });

  // ─── Widgets de la grille posés sur l'accueil ────────────────────────────
  protected readonly widgetAFaire = widgetAccueil('a-faire');
  protected readonly widgetStockDormant = widgetAccueil('stock-dormant');
  protected readonly widgetCaissesDuJour = widgetAccueil('caisses-du-jour');

  private readonly chargementPeriode = signal(false);
  private readonly chargementSyntheses = signal(false);
  private readonly echecsPeriode = signal<string[]>([]);
  private readonly echecsSyntheses = signal<string[]>([]);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dashboardService = inject(DashboardService);
  private readonly produitStatService = inject(ProduitStatService);
  private readonly tiersPayantService = inject(TiersPayantService);
  private readonly abilityService = inject(AbilityService);
  private readonly accountService = inject(AccountService);
  private readonly stockValuationReportService = inject(StockValuationReportService);
  private readonly tiersPayantReportService = inject(TiersPayantReportService);
  private readonly supplierService = inject(SupplierPerformanceReportService);
  private readonly differeApiService = inject(DiffereApiService);
  private readonly factureApiService = inject(FactureApiService);
  private readonly widgetApi = inject(DashboardWidgetApiService);
  private readonly contexteWidgets = inject(DashboardContext);
  /** Widgets autorisés au profil et compris dans la licence ; une carte n'apparaît que pour eux. */
  private readonly widgetsAutorises = signal<ReadonlySet<string>>(new Set());
  private documentStyle: CSSStyleDeclaration;
  private textColor: string;
  private textColorSecondary: string;
  private surfaceBorder: string;

  constructor() {
    this.TOP_MAX_VENTES.set(this.tops[1]);
    this.TOP_MAX_TP.set(this.tops[1]);
    this.TOP_MAX_FOURNISSEUR.set(this.tops[0]);
  }

  /**
   * Marge brute de la période, prise dans le même appel que la tuile « CA Net » voisine.
   * Le bandeau lisait celle de `mv_marge_produit` : douze mois glissants à côté d'un CA du jour.
   */
  protected readonly margePeriode = computed(() => {
    const vente = this.venteRecord();
    if (!vente) {
      return null;
    }
    const marge = vente.marge ?? 0;
    const net = vente.netAmount ?? 0;
    return {
      marge,
      cout: vente.costAmount ?? 0,
      taux: net > 0 ? (marge * 100) / net : 0,
    };
  });

  /** Évolution du CA, comparée à la période de référence (même jour de la semaine, même heure). */
  protected readonly caEvolutionPct = computed<number | null>(() => {
    const precedent = this.ventePrecedente()?.netAmount ?? 0;
    if (precedent === 0) {
      return null;
    }
    return (((this.venteRecord()?.netAmount ?? 0) - precedent) * 100) / precedent;
  });

  ngOnInit(): void {
    this.initializeChartStyles();
    this.chargerDonneesPeriode();
    this.chargerSyntheses();
    this.alertBadgeService.init();
    this.widgetApi
      .allowed()
      .pipe(catchError(() => of([])))
      .subscribe(widgets => this.widgetsAutorises.set(new Set(widgets.filter(w => w.licensed).map(w => w.key))));
    interval(RAFRAICHISSEMENT_PERIODE_MS)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.chargerDonneesPeriode();
        this.alertBadgeService.refresh();
        this.contexteWidgets.rafraichirAutomatiquement();
      });
    interval(RAFRAICHISSEMENT_SYNTHESES_MS)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.chargerSyntheses());
  }

  protected onPeriodeChange(p: PeriodeAccueil): void {
    this.activePeriode.set(p);
    this.showGraphs.set(this.toggleStateService.toggleState());
    this.chargerDonneesPeriode();
  }

  /**
   * Chiffres qui suivent le sélecteur de période. Une source en échec garde ses chiffres
   * précédents et est signalée, au lieu d'empêcher l'affichage de toutes les autres.
   */
  protected chargerDonneesPeriode(): void {
    this.chargementPeriode.set(true);
    const echecs: string[] = [];
    const periode = this.parametresPeriode();
    const reference = calculerReference(this.activePeriode(), dayjs());
    const sources = {
      ca: this.tolerer(this.dashboardService.fetchCa({ categorieChiffreAffaire: TypeCa.CA, ...periode }), 'CA', echecs),
      caAchat: this.tolerer(this.dashboardService.fetchCaAchat({ ...periode }), 'achats', echecs),
      caTypeVente: this.tolerer(this.dashboardService.fetchCaByTypeVente({ ...periode }), 'ventes par type', echecs),
      byModePaiment: this.tolerer(this.dashboardService.getCaByModePaiment({ ...periode }), 'modes de règlement', echecs),
      topVentes: this.tolerer(this.chargerTopVentes(this.TOP_MAX_VENTES()?.value), 'meilleures ventes', echecs),
      tiersPayantAchat: this.tolerer(
        this.tiersPayantService.fetchAchatTiersPayant({ ...periode, limit: this.TOP_MAX_TP()?.value }),
        'ventes par tiers payant',
        echecs,
      ),
      // Période de référence (même jour de la semaine, même heure) : alimente caEvolutionPct
      caPrecedent: this.tolerer(
        this.dashboardService.fetchCa({
          categorieChiffreAffaire: TypeCa.CA,
          dashboardPeriode: CaPeriodeFilter.daily,
          fromDate: reference.fromDate,
          toDate: reference.toDate,
          heureMax: reference.heureMax,
        }),
        'évolution du CA',
        echecs,
      ),
      topFournisseurs: this.tolerer(this.chargerTopFournisseurs(this.TOP_MAX_FOURNISSEUR().value), 'achats par fournisseur', echecs),
      facturationKpi: this.tolerer(this.factureApiService.getKpi(formaterBornes(this.activePeriode(), dayjs())), 'recouvrement', echecs),
    };

    forkJoin(sources).subscribe(data => {
      if (data.ca) {
        this.onCaSuccess(data.ca);
      }
      if (data.caAchat) {
        this.onCaAchatSuccess(data.caAchat);
      }
      this.onCaByTypeVenteSuccess(data.caTypeVente);
      if (data.byModePaiment) {
        this.onGetCaByModePaimentSuccess(data.byModePaiment);
      }
      if (data.topVentes) {
        this.topVentes.set(data.topVentes);
      }
      if (data.tiersPayantAchat) {
        this.onFetchTiersPayantSuccess(data.tiersPayantAchat);
      }
      if (data.caPrecedent) {
        this.ventePrecedente.set(data.caPrecedent.close ?? null);
        this.referenceCa.set(reference);
      }
      if (data.topFournisseurs) {
        this.topFournisseurs.set(data.topFournisseurs);
      }
      if (data.facturationKpi) {
        this.facturationKpi.set(data.facturationKpi);
      }
      this.buildAllCharts();
      this.echecsPeriode.set(echecs);
      this.chargementPeriode.set(false);
      this.lastUpdate.set(new Date());
    });
  }

  /** Encours et état du stock : indépendants de la période, rechargés moins souvent. */
  protected chargerSyntheses(): void {
    this.chargementSyntheses.set(true);
    const echecs: string[] = [];
    const sources = {
      stockValuation: this.tolerer(this.stockValuationReportService.getStockValuationSummary(), 'stock valorisé', echecs),
      creancesSummary: this.tolerer(this.tiersPayantReportService.getCreancesSummary(), 'créances tiers payant', echecs),
      differeSummary: this.tolerer(this.differeApiService.getDiffereSummary({}), 'différés', echecs),
    };

    forkJoin(sources).subscribe(data => {
      if (data.stockValuation) {
        this.stockValuationSummary.set(data.stockValuation);
      }
      if (data.creancesSummary) {
        this.creancesSummary = data.creancesSummary;
        this.totalCreances.set(this.creancesSummary.reduce((s, c) => s + (c.montantEncours ?? 0), 0));
        this.creancesPlusDe90j.set(this.creancesSummary.reduce((s, c) => s + (c.montantPlusDe90Jours ?? 0), 0));
      }
      if (data.differeSummary) {
        this.differeSummary.set(data.differeSummary);
      }
      this.echecsSyntheses.set(echecs);
      this.chargementSyntheses.set(false);
    });
  }

  protected onTriTopVentesChange(tri: TriTopVentes): void {
    this.triTopVentes.set(tri);
    this.rechargerTopVentes();
  }

  protected onTopVentesChange(top: TopSelection): void {
    this.TOP_MAX_VENTES.set(top);
    this.rechargerTopVentes();
  }

  protected widgetAutorise(cle: string): boolean {
    return this.widgetsAutorises().has(cle);
  }

  protected onTopTiersPayantChange(top: TopSelection): void {
    this.TOP_MAX_TP.set(top);
    this.tiersPayantService.fetchAchatTiersPayant({ ...this.parametresPeriode(), limit: top.value }).subscribe(res => {
      this.onFetchTiersPayantSuccess(res.body);
      this.buildTiersPayantChart();
    });
  }

  protected onTopFournisseurChange(top: TopSelection): void {
    this.TOP_MAX_FOURNISSEUR.set(top);
    this.chargerTopFournisseurs(top.value).subscribe(res => {
      this.topFournisseurs.set(res.body ?? []);
      this.buildFournisseurChart();
    });
  }

  protected buildFournisseurChart(): void {
    const items = this.topFournisseurs();
    this.fournisseurChartData.set({
      labels: items.map(f => f.fournisseurName?.slice(0, 18) ?? ''),
      datasets: [
        {
          data: items.map(f => f.montantAchat ?? 0),
          backgroundColor: ['#008cba', '#5bc0de', '#43ac6a', '#e99002', '#f04124'],
          borderWidth: 2,
        },
      ],
    });
    this.fournisseurChartOptions.set({
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: 'right', labels: { boxWidth: 12, font: { size: 10 } } } },
    });
  }

  /** Même règle que `AuthGuard` : l'administrateur passe partout, les autres selon leur droit d'accès. */
  private peutOuvrir(sujet: string, action: NavAbilityAction = 'access'): boolean {
    return this.accountService.hasAnyAuthority(Authority.ADMIN) || this.abilityService.can(action, sujet);
  }

  /** Corps de la réponse, ou null si l'appel échoue : le libellé de la source est alors noté. */
  private tolerer<T>(source: Observable<HttpResponse<T>>, libelle: string, echecs: string[]): Observable<T | null> {
    return source.pipe(
      map(res => res.body),
      catchError(() => {
        echecs.push(libelle);
        return of(null);
      }),
    );
  }

  private rechargerTopVentes(): void {
    this.chargerTopVentes(this.TOP_MAX_VENTES()?.value).subscribe(res => {
      this.topVentes.set(res.body ?? []);
      this.buildTopVentesChart();
    });
  }

  private chargerTopVentes(taille: number | undefined): Observable<HttpResponse<ProductStatRecord[]>> {
    const ordre = this.triTopVentes() === 'quantite' ? OrderBy.QUANTITY_SOLD : OrderBy.AMOUNT;
    return this.produitStatService.fetchPoduitCa({ ...this.parametresPeriode(), order: ordre, size: taille });
  }

  /**
   * Achats par fournisseur de la période affichée : ce service n'accepte que des dates.
   */
  private chargerTopFournisseurs(limit: number) {
    const { fromDate, toDate } = formaterBornes(this.activePeriode(), dayjs());
    return this.supplierService.getTopSuppliersByPeriode(fromDate, toDate, limit);
  }

  /**
   * Paramètres de période de toutes les sources : des dates explicites, que `buildPeriode` respecte
   * en mode `daily`. Les autres modes y recalculaient une fenêtre glissante de 8 jours, d'un mois…
   */
  private parametresPeriode(): { dashboardPeriode: CaPeriodeFilter; fromDate: string; toDate: string } {
    return { dashboardPeriode: CaPeriodeFilter.daily, ...formaterBornes(this.activePeriode(), dayjs()) };
  }

  private onCaSuccess(ca: VenteRecordWrapper | null): void {
    if (!ca) {
      return;
    }
    this.venteRecord.set(ca.close);
    this.canceled.set(ca.canceled);
  }

  private onCaAchatSuccess(achatRecordIn: AchatRecord | null): void {
    this.achatRecord.set(achatRecordIn);
  }

  private onCaByTypeVenteSuccess(venteByTypeRecords: VenteByTypeRecord[] | null): void {
    if (!venteByTypeRecords) {
      return;
    }
    // Les trois types que l'officine pratique. Le tiers payant était déjà rapporté par le
    // serveur mais n'aboutissait nulle part à l'écran : le bandeau n'annonçait que le
    // comptant, en le nommant « ventes », ce qui laissait croire que c'était tout.
    this.vno.set(venteByTypeRecords.find(e => e.typeVente === 'CashSale')?.venteRecord ?? null);
    this.assurance.set(venteByTypeRecords.find(e => e.typeVente === 'ThirdPartySales')?.venteRecord ?? null);
    this.venteDepot.set(venteByTypeRecords.find(e => e.typeVente === 'VenteDepot')?.venteRecord ?? null);
  }

  private onGetCaByModePaimentSuccess(venteModePaimentRecords: VenteModePaimentRecord[] | []): void {
    this.venteModePaiments.set(venteModePaimentRecords);
  }

  private onFetchTiersPayantSuccess(tps: TiersPayantAchat[] | []): void {
    this.tiersPayantAchat.set(tps);
  }

  private initializeChartStyles(): void {
    this.documentStyle = getComputedStyle(document.documentElement);
    this.textColor = textColor(this.documentStyle);
    this.textColorSecondary = textColorSecondary(this.documentStyle);
    this.surfaceBorder = surfaceBorder(this.documentStyle);
  }

  private buildAllCharts(): void {
    this.buildTopVentesChart();
    this.buildModePaimentChart();
    this.buildTiersPayantChart();
    this.buildFournisseurChart();
  }

  private buildTopVentesChart(): void {
    const enQuantite = this.triTopVentes() === 'quantite';
    this.topVentesChartData.set({
      labels: this.topVentes().map(p => p.libelle.slice(0, 20)),
      datasets: [
        {
          type: 'bar',
          label: enQuantite ? 'Quantité vendue' : 'Montant HT',
          backgroundColor: this.documentStyle.getPropertyValue(enQuantite ? '--p-primary-200' : '--p-blue-200'),
          data: this.topVentes().map(p => (enQuantite ? p.quantitySold : p.montantHt)),
        },
      ],
    });
    this.topVentesChartOptions.set(this.getCommonChartOptions());
  }

  private buildModePaimentChart(): void {
    this.modePaimentChartData.set({
      labels: this.venteModePaiments().map(p => p.libelle),
      datasets: [
        {
          data: this.venteModePaiments().map(p => p.paidAmount),
          backgroundColor: backgroundColor(this.documentStyle),
          hoverBackgroundColor: hoverBackgroundColor(this.documentStyle),
        },
      ],
    });
    this.modePaimentChartOptions.set(this.getCommonPieChartOptions());
  }

  private buildTiersPayantChart(): void {
    const bgs = backgroundColor(this.documentStyle);
    const hovers = hoverBackgroundColor(this.documentStyle);
    this.tiersPayantChartData.set({
      labels: this.tiersPayantAchat().map(p => p.tiersPayantName),
      datasets: [
        {
          data: this.tiersPayantAchat().map(p => p.montantTtc),
          backgroundColor: bgs.reverse(),
          hoverBackgroundColor: hovers.reverse(),
        },
      ],
    });
    this.tiersPayantChartOptions.set(this.getCommonPieChartOptions());
  }

  private getCommonChartOptions(): any {
    return {
      maintainAspectRatio: false,
      aspectRatio: 0.8,
      plugins: { legend: { labels: { color: this.textColor } } },
      scales: {
        y: { ticks: { color: this.textColorSecondary }, grid: { color: this.surfaceBorder } },
        x: { ticks: { color: this.textColorSecondary }, grid: { color: this.surfaceBorder } },
      },
    };
  }

  private getCommonPieChartOptions(): any {
    return {
      plugins: {
        legend: {
          position: 'bottom',
          labels: { color: this.textColor, usePointStyle: true },
        },
      },
    };
  }
}
