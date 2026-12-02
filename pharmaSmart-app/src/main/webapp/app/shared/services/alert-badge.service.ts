import { effect, inject, Injectable, signal, untracked } from '@angular/core';
import { HttpResponse } from '@angular/common/http';
import { finalize, interval, Observable, Subscription } from 'rxjs';
import { DashboardService } from 'app/home/dashboard.service';
import { AccountService } from 'app/core/auth/account.service';
import { IDashboardAlertCount } from 'app/shared/model/dashboard-alert-count.model';

/**
 * Service singleton pour les compteurs d'alertes de la pharmacie.
 * Expose des signaux réactifs consommables par la navbar, les dashboards,
 * et tout composant souhaitant afficher des badges d'alerte.
 *
 * Polling automatique toutes les 5 minutes.
 */
@Injectable({ providedIn: 'root' })
export class AlertBadgeService {
  // ─── Signaux exposés ─────────────────────────────────────────────────────

  /** Produits en alerte de péremption : périmés et proches (moins de 3 mois). Sert les badges de menu. */
  readonly peremptionCount = signal(0);

  /** Parmi eux, produits dont un lot en stock est déjà périmé : à retirer du rayon. */
  readonly perimeCount = signal(0);

  /** Valeur des lots périmés encore en stock, au prix d'achat. */
  readonly valeurPerimes = signal(0);

  /** Produits périmés de classe A ou A+ : ceux qui manqueront au comptoir. */
  readonly perimesClasseA = signal(0);

  /** Valeur des lots qui périment dans moins de 3 mois, au prix d'achat. */
  readonly valeurPeremptionsProches = signal(0);

  /** Produits proches de la péremption de classe A ou A+. */
  readonly peremptionsProchesClasseA = signal(0);

  /** Produits en rupture de stock (StockAlertType.RUPTURE) */
  readonly ruptureCount = signal(0);

  /** Produits urgents à réapprovisionner — couverture de stock insuffisante (rupture + sous seuil selon VMM) */
  readonly urgentCount = signal(0);

  /** Ajustements de stock récents (24h) */
  readonly ajustementCount = signal(0);

  /** Entrées en stock récentes (24h) */
  readonly entreeCount = signal(0);

  /** Modifications de prix récentes (24h) */
  readonly prixModifCount = signal(0);

  /** Factures tiers-payant dont l'échéance de règlement est dépassée */
  readonly facturationOverdueCount = signal(0);

  /** Factures fournisseurs échues non réglées (comptes fournisseurs AP) */
  readonly comptesFournisseursOverdueCount = signal(0);

  /**
   * Faux tant que la première réponse n'est pas arrivée : les compteurs valent alors 0 par défaut,
   * et un passage de 0 à n n'est pas une nouvelle alerte.
   */
  readonly charge = signal(false);

  /** Heure de la dernière réponse reçue. */
  readonly derniereVerification = signal<Date | null>(null);

  /** Vrai pendant une vérification demandée par l'utilisateur. */
  readonly verificationEnCours = signal(false);

  // ─── Privé ───────────────────────────────────────────────────────────────

  private readonly dashboardService = inject(DashboardService);
  private readonly compte = inject(AccountService).trackCurrentAccount();
  private pollingSubscription: Subscription | null = null;
  /** Demandé par la barre de navigation ; le chargement attend en plus qu'un utilisateur soit connecté. */
  private readonly active = signal(false);

  constructor() {
    // La barre de navigation s'affiche dès l'écran de connexion : charger à ce moment-là valait un
    // 401, ignoré, et plus rien avant le tour suivant — cinq minutes sans bandeau, cloche ni badges
    // après chaque connexion. On charge à la connexion, et on oublie tout à la déconnexion.
    effect(() => {
      const connecte = this.active() && this.compte() !== null;
      untracked(() => (connecte ? this.demarrer() : this.arreter()));
    });
  }

  // ─── API publique ─────────────────────────────────────────────────────────

  /**
   * Active le chargement : immédiat si un utilisateur est connecté, sinon dès sa connexion, puis
   * toutes les 5 minutes. Idempotent — peut être appelé plusieurs fois sans effet de bord.
   */
  init(): void {
    this.active.set(true);
  }

  /** Force un rechargement immédiat des compteurs. */
  refresh(): void {
    this.charger(this.dashboardService.getAlertCounts());
  }

  /**
   * « Vérifier maintenant » : le serveur recompte sans son cache et rafraîchit les alertes de
   * stock, au lieu de renvoyer des compteurs vieux de quelques minutes.
   */
  verifierMaintenant(): void {
    if (this.verificationEnCours()) return;
    this.verificationEnCours.set(true);
    this.charger(this.dashboardService.verifierAlertCounts().pipe(finalize(() => this.verificationEnCours.set(false))));
  }

  /** Arrête le polling (utile lors des tests). */
  destroy(): void {
    this.active.set(false);
    this.arreter();
  }

  private demarrer(): void {
    if (this.pollingSubscription) return;
    this.refresh();
    this.pollingSubscription = interval(5 * 60 * 1000).subscribe(() => this.refresh());
  }

  /** Déconnexion : les compteurs d'un utilisateur ne s'affichent pas au suivant. */
  private arreter(): void {
    this.pollingSubscription?.unsubscribe();
    this.pollingSubscription = null;
    for (const compteur of [
      this.peremptionCount,
      this.perimeCount,
      this.valeurPerimes,
      this.perimesClasseA,
      this.valeurPeremptionsProches,
      this.peremptionsProchesClasseA,
      this.ruptureCount,
      this.urgentCount,
      this.ajustementCount,
      this.entreeCount,
      this.prixModifCount,
      this.facturationOverdueCount,
      this.comptesFournisseursOverdueCount,
    ]) {
      compteur.set(0);
    }
    this.charge.set(false);
    this.derniereVerification.set(null);
  }

  private charger(requete: Observable<HttpResponse<IDashboardAlertCount>>): void {
    requete.subscribe({
      next: res => {
        const d = res.body;
        if (!d) return;
        this.peremptionCount.set(d.peremptionCount ?? 0);
        this.perimeCount.set(d.perimeCount ?? 0);
        this.valeurPerimes.set(d.valeurPerimes ?? 0);
        this.perimesClasseA.set(d.perimesClasseA ?? 0);
        this.valeurPeremptionsProches.set(d.valeurPeremptionsProches ?? 0);
        this.peremptionsProchesClasseA.set(d.peremptionsProchesClasseA ?? 0);
        this.ruptureCount.set(d.ruptureCount ?? 0);
        this.urgentCount.set(d.urgentCount ?? 0);
        this.ajustementCount.set(d.ajustementCount ?? 0);
        this.entreeCount.set(d.entreeCount ?? 0);
        this.prixModifCount.set(d.prixModifCount ?? 0);
        this.facturationOverdueCount.set(d.facturationOverdueCount ?? 0);
        this.comptesFournisseursOverdueCount.set(d.comptesFournisseursOverdueCount ?? 0);
        this.derniereVerification.set(new Date());
        this.charge.set(true);
      },
      error() {
        // Silencieux — les compteurs restent à leur dernière valeur connue
      },
    });
  }
}
