import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { lireOngletDemande } from 'app/shared/lien-detail/onglet-demande';
import { AbilityService } from 'app/core/auth/ability.service';
import { CommonModule } from '@angular/common';
import { NgbNavModule } from '@ng-bootstrap/ng-bootstrap';

import StockAlertsComponent from '../stock-alerts/stock-alerts.component';
import StockValuationComponent from '../stock-valuation/stock-valuation.component';
import RecapProduitVenduComponent from '../recap-produit-vendu/recap-produit-vendu.component';
import StockABCComponent from '../stock-abc/stock-abc.component';
// Phase 6
import DemarqueComponent from '../demarque/demarque.component';
import { SkeletonComponent } from 'app/shared/ui/skeleton/skeleton.component';

import { NavSidebarComponent } from 'app/shared/ui/nav-sidebar/nav-sidebar.component';
import { NavSectionLinkComponent } from 'app/shared/ui/nav-sidebar/nav-section-link.component';
@Component({
  selector: 'app-stock-reports',
  imports: [
    NavSidebarComponent,
    NavSectionLinkComponent,
    CommonModule,
    NgbNavModule,
    StockAlertsComponent,
    StockValuationComponent,
    RecapProduitVenduComponent,
    StockABCComponent,
    DemarqueComponent,
    SkeletonComponent,
  ],
  templateUrl: './stock-reports.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './stock-reports.component.scss',
})
export default class StockReportsComponent implements OnInit {
  active = signal<string>('stock-alerts');

  /** Menu replié : ces rapports affichent de larges tableaux et graphiques. */
  protected readonly menuReplie = signal(false);
  private readonly ability = inject(AbilityService);
  private readonly route = inject(ActivatedRoute);

  protected readonly showStockAlerts = this.ability.canSignal('display', 'rapport-stock.stock-alerts');
  protected readonly showStockValuation = this.ability.canSignal('display', 'rapport-stock.stock-valuation');
  protected readonly showRecapProduit = this.ability.canSignal('display', 'rapport-stock.recap-produit-vendu');
  protected readonly showStockAbc = this.ability.canSignal('display', 'rapport-stock.stock-abc');
  protected readonly showDemarque = this.ability.canSignal('display', 'rapport-stock.demarque');

  ngOnInit(): void {
    // `?onglet=` : lien « Détail » de l'accueil, qui ouvre directement le rapport du chiffre.
    const demande = lireOngletDemande(this.route, {
      'stock-alerts': this.showStockAlerts,
      'stock-valuation': this.showStockValuation,
      'recap-produit-vendu': this.showRecapProduit,
      'stock-abc': this.showStockAbc,
      demarque: this.showDemarque,
    });
    if (demande) {
      this.active.set(demande);
      return;
    }
    if (this.active() === 'stock-alerts' && !this.showStockAlerts()) {
      if (this.showStockValuation()) {
        this.active.set('stock-valuation');
      } else if (this.showRecapProduit()) {
        this.active.set('recap-produit-vendu');
      } else if (this.showStockAbc()) {
        this.active.set('stock-abc');
      } else if (this.showDemarque()) {
        this.active.set('demarque');
      }
    }
  }
}
