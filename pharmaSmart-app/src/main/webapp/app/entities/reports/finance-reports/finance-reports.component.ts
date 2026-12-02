import { ActivatedRoute } from '@angular/router';
import { lireOngletDemande } from 'app/shared/lien-detail/onglet-demande';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NgbNavModule } from '@ng-bootstrap/ng-bootstrap';
import { AbilityService } from 'app/core/auth/ability.service';

import PnlAnalytiqueComponent from '../pnl-analytique/pnl-analytique.component';
import VieillissementCreancesComponent from '../vieillissement-creances/vieillissement-creances.component';
import ConcentrationPayersComponent from '../concentration-payers/concentration-payers.component';
import CashFlowBfrComponent from '../cash-flow-bfr/cash-flow-bfr.component';
import ProfitabilityAnalysisComponent from '../profitability-analysis/profitability-analysis.component';
import FinanceCreancesComponent from '../finance-creances/finance-creances.component';

import SituationCreancesComponent from '../situation-creances/situation-creances.component';
import VieillissementDifferesComponent from '../vieillissement-differes/vieillissement-differes.component';
import AvoirsAnalyticsComponent from '../avoirs-analytics/avoirs-analytics.component';
import TauxRecouvrementTpComponent from '../taux-recouvrement-tp/taux-recouvrement-tp.component';
import { SkeletonComponent } from 'app/shared/ui/skeleton/skeleton.component';

import { NavSidebarComponent } from 'app/shared/ui/nav-sidebar/nav-sidebar.component';
import { NavSectionLinkComponent } from 'app/shared/ui/nav-sidebar/nav-section-link.component';
@Component({
  selector: 'app-finance-reports',
  imports: [
    NavSidebarComponent,
    NavSectionLinkComponent,
    CommonModule,
    NgbNavModule,
    PnlAnalytiqueComponent,
    VieillissementCreancesComponent, // conservé — utilisé dans finance-creances
    ConcentrationPayersComponent, // conservé — utilisé dans finance-creances
    CashFlowBfrComponent,
    ProfitabilityAnalysisComponent,
    FinanceCreancesComponent,
    SituationCreancesComponent,
    VieillissementDifferesComponent,
    AvoirsAnalyticsComponent,
    TauxRecouvrementTpComponent,
    SkeletonComponent,
  ],
  templateUrl: './finance-reports.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './finance-reports.component.scss',
})
export default class FinanceReportsComponent implements OnInit {
  active = signal<string>('pnl-analytique');

  /** Menu replié : ces rapports affichent de larges tableaux et graphiques. */
  protected readonly menuReplie = signal(false);
  private readonly ability = inject(AbilityService);
  private readonly route = inject(ActivatedRoute);

  protected readonly showPnlAnalytique = this.ability.canSignal('display', 'rapport-finance.pnl-analytique');
  protected readonly showProfitability = this.ability.canSignal('display', 'rapport-finance.profitability');
  protected readonly showCreances = this.ability.canSignal('display', 'rapport-finance.creances');
  protected readonly showCashFlowBfr = this.ability.canSignal('display', 'rapport-finance.cash-flow-bfr');
  // Phase 4
  protected readonly showSituationCreances = this.ability.canSignal('display', 'rapport-finance.situation-creances');
  protected readonly showVieillissementDiff = this.ability.canSignal('display', 'rapport-finance.vieillissement-differes');
  protected readonly showAvoirsAnalytics = this.ability.canSignal('display', 'rapport-finance.avoirs-analytics');
  protected readonly showTauxRecouvrement = this.ability.canSignal('display', 'rapport-finance.taux-recouvrement-tp');
  // Désactivés en HTML (migré vers finance-creances) — À SUPPRIMER après TNR
  protected readonly showVieillissement = this.ability.canSignal('display', 'rapport-finance.vieillissement-creances');
  protected readonly showConcentration = this.ability.canSignal('display', 'rapport-finance.concentration-payers');

  ngOnInit(): void {
    // `?onglet=` : lien « Détail » de l'accueil ou d'une tuile, qui ouvre directement le rapport du chiffre.
    const demande = lireOngletDemande(this.route, {
      'pnl-analytique': this.showPnlAnalytique,
      profitability: this.showProfitability,
      creances: this.showCreances,
      'cash-flow-bfr': this.showCashFlowBfr,
      'situation-creances': this.showSituationCreances,
      'vieillissement-differes': this.showVieillissementDiff,
      'avoirs-analytics': this.showAvoirsAnalytics,
      'taux-recouvrement-tp': this.showTauxRecouvrement,
    });
    if (demande) {
      this.active.set(demande);
      return;
    }
    if (this.active() === 'pnl-analytique' && !this.showPnlAnalytique()) {
      if (this.showProfitability()) {
        this.active.set('profitability');
      } else if (this.showCreances()) {
        this.active.set('creances');
      } else if (this.showCashFlowBfr()) {
        this.active.set('cash-flow-bfr');
      } else if (this.showSituationCreances()) {
        this.active.set('situation-creances');
      } else if (this.showVieillissementDiff()) {
        this.active.set('vieillissement-differes');
      } else if (this.showAvoirsAnalytics()) {
        this.active.set('avoirs-analytics');
      } else if (this.showTauxRecouvrement()) {
        this.active.set('taux-recouvrement-tp');
      }
    }
  }
}
