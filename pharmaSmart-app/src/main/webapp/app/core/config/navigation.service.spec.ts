import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';

import { NAV_ACCENTS, NavigationService, NavMenuActions } from './navigation.service';
import { LayoutService } from './layout.service';
import { NavStore } from 'app/core/store/nav.store';
import { AccountService } from 'app/core/auth/account.service';
import { AlertesOfficineService } from 'app/shared/alertes/alertes-officine.service';
import { AlerteOfficine, GraviteAlerte } from 'app/shared/alertes/alertes-officine.model';
import { PeremptionAlertService } from 'app/shared/services/peremption-alert.service';
import { TauriPrinterService } from 'app/shared/services/tauri-printer.service';
import { INavNode } from 'app/shared/model/nav-item.model';
import { NavItem } from 'app/layouts/navbar/navbar-item.model';
import { Account } from 'app/core/auth/account.model';

/** Arbre minimal renvoyé par le NavStore. */
const node = (over: Partial<INavNode>): INavNode =>
  ({ id: 1, code: 'x', libelle: 'X', targetType: 'ROUTE', ordre: 1, ...over }) as INavNode;

const account = (authorities: string[]): Account => ({ authorities }) as Account;

const noopActions: NavMenuActions = {
  onLogin: jest.fn(),
  onLogout: jest.fn(),
  onOpenConfigEditor: jest.fn(),
  onOpenAppSettings: jest.fn(),
};

describe('NavigationService', () => {
  let service: NavigationService;
  let navTree: ReturnType<typeof signal<INavNode[]>>;
  let currentAccount: ReturnType<typeof signal<Account | null>>;
  let alertes: ReturnType<typeof signal<AlerteOfficine[]>>;
  let isTauri: boolean;

  /** Aplatit l'arbre pour retrouver une entrée par son identifiant. */
  const find = (items: NavItem[], id: string): NavItem | undefined => {
    for (const item of items) {
      if (item.id === id) return item;
      const hit = item.children && find(item.children, id);
      if (hit) return hit;
    }
    return undefined;
  };

  beforeEach(() => {
    localStorage.clear();
    navTree = signal<INavNode[]>([]);
    currentAccount = signal<Account | null>(null);
    isTauri = false;
    alertes = signal<AlerteOfficine[]>([]);

    TestBed.configureTestingModule({
      providers: [
        NavigationService,
        LayoutService,
        { provide: TranslateService, useValue: { instant: (key: string) => key } },
        { provide: NavStore, useValue: { navTree } },
        { provide: AccountService, useValue: { trackCurrentAccount: () => currentAccount } },
        { provide: PeremptionAlertService, useValue: { urgentCount: signal(0) } },
        { provide: TauriPrinterService, useValue: { isRunningInTauri: () => isTauri } },
        { provide: AlertesOfficineService, useValue: { alertesATraiter: alertes } },
      ],
    });
    service = TestBed.inject(NavigationService);
  });

  describe('buildNavItems — utilisateur anonyme', () => {
    it('n’expose que le menu Compte', () => {
      const items = service.buildNavItems(noopActions);

      expect(items).toHaveLength(1);
      expect(items[0].id).toBe('account');
      expect(items[0].children?.map(c => c.id)).toEqual(['layout.toggle', 'chrome', 'account.divider', 'account.login']);
    });

    it('coche la couleur de l’application courante et bascule au clic', () => {
      localStorage.clear();
      const chromes = () => find(service.buildNavItems(noopActions), 'chrome')!.children!;
      // CHROMES garde le défaut du poste en tête : Indigo depuis le choix du thème par défaut.
      expect(chromes().map(c => c.id)).toEqual([
        'chrome.prevente-comptant',
        'chrome.actuel',
        'chrome.comptant',
        'chrome.assurance',
        'chrome.prevente-carnet',
      ]);
      expect(
        chromes()
          .filter(c => c.faIcon)
          .map(c => c.id),
      ).toEqual(['chrome.prevente-comptant']);
      expect(chromes().every(c => !!c.swatch)).toBe(true);

      // Désigné par son identifiant : l'ajout d'une couleur ne doit pas déplacer ce test.
      chromes().find(c => c.id === 'chrome.assurance')!.click!();

      expect(
        chromes()
          .filter(c => c.faIcon)
          .map(c => c.id),
      ).toEqual(['chrome.assurance']);
      expect(document.documentElement.getAttribute('data-chrome')).toBe('assurance');
    });

    it('ajoute les paramètres serveur sous Tauri seulement', () => {
      expect(find(service.buildNavItems(noopActions), 'server-settings')).toBeUndefined();

      isTauri = true;

      expect(find(service.buildNavItems(noopActions), 'server-settings')).toBeDefined();
    });
  });

  describe('buildNavItems — utilisateur connecté', () => {
    beforeEach(() => {
      currentAccount.set(account(['ROLE_USER']));
      navTree.set([node({ code: 'ventes', libelle: 'Ventes', routerLink: '/sales' })]);
    });

    it('construit l’arbre du store, puis le menu Compte', () => {
      const items = service.buildNavItems(noopActions);

      expect(items.map(i => i.id)).toEqual(['ventes', 'account']);
      expect(find(items, 'account.logout')).toBeDefined();
    });

    it('réserve la configuration avancée aux administrateurs sous Tauri', () => {
      currentAccount.set(account(['ROLE_ADMIN']));
      expect(find(service.buildNavItems(noopActions), 'app-config')).toBeUndefined();

      isTauri = true;

      expect(find(service.buildNavItems(noopActions), 'app-config')).toBeDefined();
    });

    it('annonce le mode vers lequel la bascule mène, pas le mode courant', () => {
      TestBed.inject(LayoutService).setLayoutMode('sidebar');
      expect(find(service.buildNavItems(noopActions), 'layout.toggle')?.label).toBe('Menu horizontal');

      TestBed.inject(LayoutService).setLayoutMode('navbar');
      expect(find(service.buildNavItems(noopActions), 'layout.toggle')?.label).toBe('Menu vertical');
    });

    it('donne une teinte distincte à chaque entrée de premier niveau, reprise par ses sous-entrées', () => {
      navTree.set(
        Array.from({ length: NAV_ACCENTS.length - 1 }, (_, i) =>
          node({ id: i + 1, code: `m${i}`, libelle: `M${i}`, ordre: i, routerLink: `/m${i}` }),
        ),
      );
      const items = service.buildNavItems(noopActions);

      expect(new Set(items.map(i => i.accent)).size).toBe(items.length);
      const accountMenu = find(items, 'account')!;
      expect(find(items, 'account.logout')?.accent).toBe(accountMenu.accent);
    });
  });

  describe('applyNavBadges', () => {
    /** Alerte telle que la rend le centre d'alertes : déjà comptée et filtrée par les droits. */
    const alerte = (code: string, gravite: GraviteAlerte, nombre: number, route: string): AlerteOfficine => ({
      code,
      libelle: code,
      detail: '',
      icone: '',
      gravite,
      nombre,
      contexte: null,
      lien: { route: [route] },
    });

    const tree = (): NavItem[] => [
      {
        id: 'stock',
        label: 'Stock',
        children: [
          { id: 'commande', label: 'Commandes', routerLink: '/commande' },
          { id: 'peremption', label: 'Péremptions', routerLink: '/gestion-peremption' },
        ],
      },
      { id: 'facturation', label: 'Facturation', routerLink: '/facturation' },
      { id: 'ventes', label: 'Ventes', routerLink: '/sales' },
    ];

    it('ne pose aucun badge sans alerte à traiter', () => {
      const items = tree();

      service.applyNavBadges(items);

      expect(items.every(i => i.badge === undefined)).toBe(true);
    });

    it('marque Commandes du nombre « à commander », en orange comme dans le panneau', () => {
      alertes.set([alerte('ruptures', 'CRITIQUE', 3, '/reports/stock'), alerte('a-commander', 'A_TRAITER', 7, '/commande')]);
      const items = tree();

      service.applyNavBadges(items);

      // Les ruptures se traitent dans le rapport de stock : elles ne gonflent plus le badge des commandes.
      expect(find(items, 'commande')?.badge).toBe(7);
      expect(find(items, 'commande')?.badgeSeverity).toBe('warning');
    });

    it('additionne les alertes d’un même écran, en rouge si l’une est critique', () => {
      alertes.set([
        alerte('perimes', 'CRITIQUE', 2, '/gestion-peremption'),
        alerte('peremptions-proches', 'A_TRAITER', 9, '/gestion-peremption'),
      ]);
      const items = tree();

      service.applyNavBadges(items);

      expect(find(items, 'peremption')?.badge).toBe(11);
      expect(find(items, 'peremption')?.badgeSeverity).toBe('danger');
    });

    it('laisse en orange un écran dont aucune alerte n’est critique', () => {
      alertes.set([
        alerte('factures-tp-echues', 'A_TRAITER', 4, '/facturation'),
        alerte('factures-fournisseurs-echues', 'A_TRAITER', 1, '/facturation'),
      ]);
      const items = tree();

      service.applyNavBadges(items);

      expect(find(items, 'facturation')?.badge).toBe(5);
      expect(find(items, 'facturation')?.badgeSeverity).toBe('warning');
    });

    it('propage la somme des enfants sur le parent, dans la couleur de la plus grave', () => {
      alertes.set([alerte('a-commander', 'A_TRAITER', 2, '/commande'), alerte('perimes', 'CRITIQUE', 5, '/gestion-peremption')]);
      const items = tree();

      service.applyNavBadges(items);

      expect(find(items, 'stock')?.badge).toBe(7);
      expect(find(items, 'stock')?.badgeSeverity).toBe('danger');
    });

    it('efface un badge devenu obsolète', () => {
      alertes.set([alerte('perimes', 'CRITIQUE', 5, '/gestion-peremption')]);
      const items = tree();
      service.applyNavBadges(items);
      expect(find(items, 'peremption')?.badge).toBe(5);

      alertes.set([]);
      service.applyNavBadges(items);

      expect(find(items, 'peremption')?.badge).toBeUndefined();
      expect(find(items, 'stock')?.badge).toBeUndefined();
    });
  });
});
