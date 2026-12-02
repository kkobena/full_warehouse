import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { AbilityService } from 'app/core/auth/ability.service';
import { AccountService } from 'app/core/auth/account.service';
import { Authority } from 'app/config/authority.constants';
import { AlertBadgeService } from 'app/shared/services/alert-badge.service';
import { AlerteOfficine, DEFINITIONS_ALERTES, DroitRequis, GraviteAlerte, GROUPES_ALERTES, GroupeAlertes } from './alertes-officine.model';

/** Durée du signal visuel d'une nouvelle alerte : une seule pulsation, jamais en boucle (WCAG 2.2.2). */
const DUREE_SIGNAL_MS = 2_000;

/**
 * Centre d'alertes : ce que la cloche compte, ce que le panneau liste et ce que le bandeau de
 * l'accueil résume. Les compteurs viennent d'`AlertBadgeService` ; ce service les classe par
 * gravité et ne garde que les alertes que l'utilisateur a le droit de traiter.
 */
@Injectable({ providedIn: 'root' })
export class AlertesOfficineService {
  /** Panneau ouvert : un seul pour l'application, ouvert depuis la cloche ou l'accueil. */
  readonly panneauOuvert = signal(false);

  /** Vrai le temps d'une pulsation, quand le nombre d'alertes à traiter augmente. */
  readonly nouvelleAlerte = signal(false);

  /** Phrase lue par les lecteurs d'écran quand une alerte arrive (`aria-live`). */
  readonly annonce = signal('');

  /** Faux pour un profil qu'aucune alerte ne concerne : la cloche n'a alors pas lieu d'être. */
  readonly disponible = computed(() => this.definitionsVisibles().length > 0);

  /** Alertes en cours (nombre > 0), dans l'ordre des définitions. */
  readonly alertes = computed<AlerteOfficine[]>(() =>
    this.definitionsVisibles()
      .map(def => ({
        code: def.code,
        libelle: def.libelle,
        detail: def.detail,
        icone: def.icone,
        gravite: def.gravite,
        nombre: def.compter(this.badges),
        contexte: def.contexte?.(this.badges) ?? null,
        lien: def.lien ?? null,
      }))
      .filter(alerte => alerte.nombre > 0),
  );

  /** Critiques et à traiter : ce qui demande une action. */
  readonly alertesATraiter = computed(() => this.alertes().filter(alerte => alerte.gravite !== 'ACTIVITE'));

  /**
   * Ce que compte la cloche : le nombre de sujets à traiter, pas la somme des produits. Additionner
   * 14 ruptures et 31 péremptions donnerait un « 45 » qui ne se lit pas.
   */
  readonly nombreATraiter = computed(() => this.alertesATraiter().length);

  readonly graviteMax = computed<GraviteAlerte | null>(() => {
    const alertes = this.alertesATraiter();
    if (alertes.some(alerte => alerte.gravite === 'CRITIQUE')) {
      return 'CRITIQUE';
    }
    return alertes.length > 0 ? 'A_TRAITER' : null;
  });

  readonly groupes = computed<GroupeAlertes[]>(() =>
    GROUPES_ALERTES.map(groupe => ({ ...groupe, alertes: this.alertes().filter(alerte => alerte.gravite === groupe.gravite) })).filter(
      groupe => groupe.alertes.length > 0,
    ),
  );

  /** Libellé accessible de la cloche : le nombre seul ne dit ni quoi ni à quel point c'est grave. */
  readonly libelleCloche = computed(() => {
    const total = this.nombreATraiter();
    if (total === 0) {
      return 'Alertes : rien à traiter';
    }
    const critiques = this.alertesATraiter().filter(alerte => alerte.gravite === 'CRITIQUE').length;
    const sujets = `${total} sujet${total > 1 ? 's' : ''} à traiter`;
    return critiques > 0 ? `Alertes : ${sujets}, dont ${critiques} critique${critiques > 1 ? 's' : ''}` : `Alertes : ${sujets}`;
  });

  readonly derniereVerification = inject(AlertBadgeService).derniereVerification;

  /** Faux avant la première réponse : « rien à traiter » ne se dit qu'une fois les compteurs connus. */
  readonly charge = inject(AlertBadgeService).charge;

  readonly verificationEnCours = inject(AlertBadgeService).verificationEnCours;

  private readonly badges = inject(AlertBadgeService);
  private readonly ability = inject(AbilityService);
  private readonly account = inject(AccountService);

  /** Alertes que l'utilisateur peut voir, comptées ou non. */
  private readonly definitionsVisibles = computed(() => DEFINITIONS_ALERTES.filter(def => this.aLesDroits(def.droits)));

  private precedent: number | null = null;
  private minuterie: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    // Le chargement des compteurs est lancé par la barre de navigation ou latérale, une fois
    // l'utilisateur connecté ; ce service ne fait que les lire.
    // Une pulsation quand le nombre de sujets augmente — pas au premier chargement, où tout
    // passe de 0 à n sans que rien ne soit nouveau.
    effect(() => {
      if (!this.badges.charge()) {
        return;
      }
      const total = this.nombreATraiter();
      untracked(() => {
        if (this.precedent !== null && total > this.precedent) {
          this.signalerNouvelleAlerte(total);
        }
        this.precedent = total;
      });
    });
  }

  ouvrirPanneau(): void {
    this.panneauOuvert.set(true);
  }

  fermerPanneau(): void {
    this.panneauOuvert.set(false);
  }

  verifierMaintenant(): void {
    this.badges.verifierMaintenant();
  }

  /**
   * Règle d'`AuthGuard` pour l'accès à une route (l'administrateur passe partout) ; l'affichage
   * d'une section, lui, n'est jamais accordé d'office, comme dans les écrans qui le vérifient.
   */
  private aLesDroits(droits: DroitRequis[]): boolean {
    const admin = this.account.hasAnyAuthority(Authority.ADMIN);
    return droits.every(droit => (droit.action === 'access' && admin) || this.ability.can(droit.action, droit.sujet));
  }

  private signalerNouvelleAlerte(total: number): void {
    this.annonce.set(`Nouvelle alerte : ${total} sujet${total > 1 ? 's' : ''} à traiter`);
    this.nouvelleAlerte.set(true);
    if (this.minuterie) {
      clearTimeout(this.minuterie);
    }
    this.minuterie = setTimeout(() => this.nouvelleAlerte.set(false), DUREE_SIGNAL_MS);
  }
}
