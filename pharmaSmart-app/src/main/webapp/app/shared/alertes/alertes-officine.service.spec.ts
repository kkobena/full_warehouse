import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { AbilityService } from 'app/core/auth/ability.service';
import { AccountService } from 'app/core/auth/account.service';
import { AlertBadgeService } from 'app/shared/services/alert-badge.service';
import { AlertesOfficineService } from './alertes-officine.service';

describe('AlertesOfficineService', () => {
  let service: AlertesOfficineService;
  let droits: ReturnType<typeof signal<string[]>>;
  let admin: boolean;
  let badges: {
    ruptureCount: ReturnType<typeof signal<number>>;
    peremptionCount: ReturnType<typeof signal<number>>;
    perimeCount: ReturnType<typeof signal<number>>;
    valeurPerimes: ReturnType<typeof signal<number>>;
    perimesClasseA: ReturnType<typeof signal<number>>;
    valeurPeremptionsProches: ReturnType<typeof signal<number>>;
    peremptionsProchesClasseA: ReturnType<typeof signal<number>>;
    urgentCount: ReturnType<typeof signal<number>>;
    facturationOverdueCount: ReturnType<typeof signal<number>>;
    comptesFournisseursOverdueCount: ReturnType<typeof signal<number>>;
    ajustementCount: ReturnType<typeof signal<number>>;
    prixModifCount: ReturnType<typeof signal<number>>;
    entreeCount: ReturnType<typeof signal<number>>;
    charge: ReturnType<typeof signal<boolean>>;
    derniereVerification: ReturnType<typeof signal<Date | null>>;
  };

  /** Droits au format `action:sujet`. */
  const TOUS_LES_DROITS = [
    'access:rapport-stock',
    'display:rapport-stock.stock-alerts',
    'access:peremptions',
    'access:commande',
    'access:factures',
    'display:facturation.factures',
    'display:facturation.comptes-fournisseurs',
    'access:ajustements',
    'access:rapport-ventes',
  ];

  beforeEach(() => {
    jest.useFakeTimers();
    admin = false;
    droits = signal<string[]>(TOUS_LES_DROITS);
    badges = {
      ruptureCount: signal(0),
      peremptionCount: signal(0),
      perimeCount: signal(0),
      valeurPerimes: signal(0),
      perimesClasseA: signal(0),
      valeurPeremptionsProches: signal(0),
      peremptionsProchesClasseA: signal(0),
      urgentCount: signal(0),
      facturationOverdueCount: signal(0),
      comptesFournisseursOverdueCount: signal(0),
      ajustementCount: signal(0),
      prixModifCount: signal(0),
      entreeCount: signal(0),
      charge: signal(false),
      derniereVerification: signal<Date | null>(null),
    };

    TestBed.configureTestingModule({
      providers: [
        { provide: AlertBadgeService, useValue: badges },
        { provide: AbilityService, useValue: { can: (action: string, sujet: string) => droits().includes(`${action}:${sujet}`) } },
        { provide: AccountService, useValue: { hasAnyAuthority: () => admin } },
      ],
    });
    service = TestBed.inject(AlertesOfficineService);
  });

  afterEach(() => jest.useRealTimers());

  it('sépare les périmés, critiques, des péremptions proches, à traiter', () => {
    badges.peremptionCount.set(12);
    badges.perimeCount.set(3);

    const alertes = service.alertes();
    expect(alertes.find(a => a.code === 'perimes')).toMatchObject({ gravite: 'CRITIQUE', nombre: 3 });
    expect(alertes.find(a => a.code === 'peremptions-proches')).toMatchObject({ gravite: 'A_TRAITER', nombre: 9 });
  });

  it('donne aux péremptions la valeur immobilisée et la part en classe A', () => {
    badges.peremptionCount.set(12);
    badges.perimeCount.set(3);
    badges.valeurPerimes.set(45000);
    badges.perimesClasseA.set(1);
    badges.valeurPeremptionsProches.set(120000);

    const alertes = service.alertes();
    const perimes = alertes.find(a => a.code === 'perimes')!.contexte!;
    expect(perimes).toMatch(/^45\s000 .+ immobilisés au prix d'achat HT · dont 1 produit de classe A$/);
    // Aucune classe A touchée : la phrase s'arrête à la valeur.
    expect(alertes.find(a => a.code === 'peremptions-proches')!.contexte).toMatch(/^120\s000 .+ immobilisés au prix d'achat HT$/);
  });

  it('ne dit rien du contexte quand il n’y a ni valeur ni classe A', () => {
    badges.peremptionCount.set(2);
    badges.perimeCount.set(2);

    expect(service.alertes().find(a => a.code === 'perimes')!.contexte).toBeNull();
    expect(service.alertes().find(a => a.code === 'ruptures')).toBeUndefined();
  });

  it('classe les alertes par gravité et ne compte que les sujets à traiter', () => {
    badges.ruptureCount.set(14);
    badges.urgentCount.set(22);
    badges.ajustementCount.set(7);

    expect(service.groupes().map(g => [g.gravite, g.alertes.map(a => a.code)])).toEqual([
      ['CRITIQUE', ['ruptures']],
      ['A_TRAITER', ['a-commander']],
      ['ACTIVITE', ['ajustements']],
    ]);
    // Deux sujets, et non 14 + 22 produits ; l'activité n'est jamais comptée.
    expect(service.nombreATraiter()).toBe(2);
    expect(service.graviteMax()).toBe('CRITIQUE');
    expect(service.libelleCloche()).toBe('Alertes : 2 sujets à traiter, dont 1 critique');
  });

  it('passe en « à traiter » quand aucune alerte critique ne subsiste', () => {
    badges.facturationOverdueCount.set(5);
    expect(service.graviteMax()).toBe('A_TRAITER');
  });

  it("masque l'alerte dont l'utilisateur ne peut pas ouvrir l'écran", () => {
    badges.ruptureCount.set(3);
    badges.urgentCount.set(4);
    droits.set(TOUS_LES_DROITS.filter(d => d !== 'access:commande' && d !== 'display:rapport-stock.stock-alerts'));

    expect(service.alertes().map(a => a.code)).toEqual([]);
  });

  it("accorde l'accès aux routes à l'administrateur, mais pas l'affichage d'une section", () => {
    admin = true;
    droits.set([]);
    badges.urgentCount.set(4);
    badges.ruptureCount.set(3);

    // `/commande` : accès seul, accordé d'office. Ruptures : la section du rapport reste à autoriser.
    expect(service.alertes().map(a => a.code)).toEqual(['a-commander']);
  });

  it("n'est pas disponible pour un profil qu'aucune alerte ne concerne", () => {
    droits.set([]);
    expect(service.disponible()).toBe(false);
  });

  it('signale une nouvelle alerte par une seule pulsation, pas au premier chargement', () => {
    badges.ruptureCount.set(3);
    badges.charge.set(true);
    TestBed.tick();
    expect(service.nouvelleAlerte()).toBe(false);

    badges.urgentCount.set(4);
    TestBed.tick();
    expect(service.nouvelleAlerte()).toBe(true);
    expect(service.annonce()).toBe('Nouvelle alerte : 2 sujets à traiter');

    jest.advanceTimersByTime(2_000);
    expect(service.nouvelleAlerte()).toBe(false);
  });

  it("ne signale rien quand le nombre d'alertes baisse", () => {
    badges.ruptureCount.set(3);
    badges.urgentCount.set(4);
    badges.charge.set(true);
    TestBed.tick();

    badges.urgentCount.set(0);
    TestBed.tick();
    expect(service.nouvelleAlerte()).toBe(false);
  });
});
