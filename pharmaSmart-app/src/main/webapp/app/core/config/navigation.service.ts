import { inject, Injectable } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { NavItem, navItemIdFromLabel } from 'app/layouts/navbar/navbar-item.model';
import { PeremptionAlertService } from '../../shared/services/peremption-alert.service';
import { AlertesOfficineService } from 'app/shared/alertes/alertes-officine.service';
import { AccountService } from '../auth/account.service';
import { TauriPrinterService } from '../../shared/services/tauri-printer.service';
import { LayoutService } from './layout.service';
import { CHROMES } from 'app/core/theme/chrome-theme';
import { ChromeThemeService } from 'app/core/theme/chrome-theme.service';
import { Authority } from '../../config/authority.constants';
import { NavStore } from 'app/core/store/nav.store';
import { INavNode } from 'app/shared/model/nav-item.model';
import { IconProp } from '@fortawesome/fontawesome-svg-core';
import {
  faAlignJustify,
  faArrowsAltH,
  faArrowsRotate,
  faBars,
  faBook,
  faBookmark,
  faBoxOpen,
  faBuilding,
  faCalculator,
  faCalendarTimes,
  faCashRegister,
  faCheck,
  faChartBar,
  faClipboardList,
  faClock,
  faCog,
  faCogs,
  faCoins,
  faCreditCard,
  faDesktop,
  faDollarSign,
  faExclamationTriangle,
  faFileAlt,
  faFileCirclePlus,
  faFileInvoice,
  faFilePen,
  faLightbulb,
  faDownload,
  faLock,
  faMoneyBill,
  faPercent,
  faRotateLeft,
  faSdCard,
  faServer,
  faShield,
  faShippingFast,
  faShoppingBag,
  faShoppingCart,
  faSitemap,
  faSlidersH,
  faSortAmountDown,
  faStar,
  faStore,
  faStream,
  faTable,
  faTableCells,
  faTags,
  faThList,
  faTrash,
  faTruck,
  faUsers,
  faWallet,
} from '@fortawesome/free-solid-svg-icons';

/**
 * Teintes des entrées de premier niveau, dans l'ordre d'attribution (`--nav-hue-*`,
 * icon-colors-global.scss). Ordonnées pour que deux voisines ne se ressemblent pas.
 */
export const NAV_ACCENTS = [
  'emerald',
  'blue',
  'amber',
  'violet',
  'rose',
  'teal',
  'orange',
  'indigo',
  'lime',
  'fuchsia',
  'cyan',
  'pink',
].map(hue => `var(--nav-hue-${hue})`);

/**
 * Entrées nav_item de premier niveau rangées dans « Mon compte » plutôt que dans la barre :
 * « Mon compte » est construit ici et n'a pas de ligne nav_item pour les accueillir
 * (cf. migration V2.1.43).
 */
const ACCOUNT_MENU_CODES = new Set(['dashboard-perso']);

export interface NavigationOptions {
  includeNewSale?: boolean;
  additionalAccountMenuItems?: NavItem[];
}

/**
 * Actions que le chrome de navigation délègue à son composant hôte.
 *
 * La bascule de mode (`layout.toggle`) n'y figure pas : elle ne dépend d'aucun
 * état du composant et est traitée directement par le service.
 */
export interface NavMenuActions {
  onLogin: () => void;
  onLogout: () => void;
  onOpenConfigEditor: () => void;
  onOpenAppSettings: () => void;
}

@Injectable({
  providedIn: 'root',
})
export class NavigationService {
  private readonly translate = inject(TranslateService);
  private readonly peremptionAlertService = inject(PeremptionAlertService);
  private readonly navStore = inject(NavStore);
  private readonly alertesOfficine = inject(AlertesOfficineService);
  private readonly accountService = inject(AccountService);
  private readonly tauriPrinterService = inject(TauriPrinterService);
  private readonly layoutService = inject(LayoutService);
  private readonly chromeThemeService = inject(ChromeThemeService);

  /**
   * Construit l'arbre de navigation complet, identique pour la navbar
   * horizontale et le rail vertical : entrées du `NavStore`, menu Compte, et
   * entrées propres au chrome (bascule de mode, guide, configuration).
   *
   * C'est la source unique des deux barres — c'est ce qui garantit qu'elles
   * n'affichent jamais des menus différents.
   */
  buildNavItems(actions: NavMenuActions): NavItem[] {
    const account = this.accountService.trackCurrentAccount()();
    const isTauri = this.tauriPrinterService.isRunningInTauri();
    // Le libellé annonce le mode vers lequel on bascule, pas le mode courant.
    const layoutToggle: NavItem = {
      id: 'layout.toggle',
      label: this.layoutService.isSidebar() ? 'Menu horizontal' : 'Menu vertical',
      faIcon: faBars,
      click: () => this.layoutService.toggleLayout(),
    };
    const chromeMenu: NavItem = {
      id: 'chrome',
      label: 'Couleur de l’application',
      children: CHROMES.map(chrome => ({
        id: `chrome.${chrome.name}`,
        label: chrome.label,
        faIcon: this.chromeThemeService.chrome() === chrome.name ? faCheck : undefined,
        swatch: chrome.swatch,
        click: () => this.chromeThemeService.setChrome(chrome.name),
      })),
    };
    const menuDivider: NavItem = { id: 'account.divider', label: '', divider: true };

    if (!account) {
      const anonymousItems: NavItem[] = [
        layoutToggle,
        chromeMenu,
        menuDivider,
        {
          id: 'account.login',
          label: 'Se connecter',
          faIcon: 'sign-out-alt',
          click: actions.onLogin,
        },
      ];
      if (isTauri) {
        anonymousItems.unshift({
          id: 'server-settings',
          label: 'Paramètres Serveur',
          faIcon: faServer,
          click: actions.onOpenAppSettings,
        });
      }
      return this.buildUnauthenticatedNavItems(anonymousItems);
    }

    const isAdmin = this.hasAnyAuthority(Authority.ADMIN, account.authorities);
    const accountItems: NavItem[] = [
      layoutToggle,
      chromeMenu,
      menuDivider,
      {
        id: 'account.logout',
        label: 'Se déconnecter',
        faIcon: 'sign-out-alt',
        click: actions.onLogout,
      },
    ];
    if (isAdmin && isTauri) {
      accountItems.unshift({
        id: 'app-config',
        label: 'Configuration avancée',
        faIcon: faSlidersH,
        click: actions.onOpenConfigEditor,
      });
    }

    // Mise à jour du poste : pertinente uniquement dans l'application de bureau, où
    // l'exécutable peut être remplacé. Volontairement ouverte à tous les utilisateurs
    // et pas aux seuls administrateurs — c'est l'opérateur présent devant le poste qui
    // choisit le moment d'installer, et lui seul sait s'il est en pleine vente.
    if (isTauri) {
      accountItems.unshift({
        id: 'client-update',
        label: 'Mise à jour du poste',
        faIcon: faDownload,
        routerLink: '/mise-a-jour',
      });
    }

    // « Guide des fonctionnalités » n'est plus poussé ici : il est devenu une entrée
    // nav_item du module Administration (migration V1.9.5), donc soumise au même
    // paramétrage de droits et au même ordre personnalisable que le reste du menu.
    return this.buildNavItemsFromStore({ additionalAccountMenuItems: accountItems });
  }

  /**
   * Construit le menu depuis le NavStore dynamique.
   */
  buildNavItemsFromStore(options: NavigationOptions = {}): NavItem[] {
    const tree = this.navStore.navTree();
    if (!tree.length) {
      return [];
    }
    const items = this.mapNodesToNavItems(tree.filter(n => !ACCOUNT_MENU_CODES.has(n.code)));
    const accountEntries = this.mapNodesToNavItems(tree.filter(n => ACCOUNT_MENU_CODES.has(n.code)));
    items.push(this.buildAccountMenu(options, accountEntries));
    return this.applyNavAccents(items);
  }

  /**
   * Build unauthenticated navigation items
   */
  buildUnauthenticatedNavItems(additionalItems: NavItem[] = []): NavItem[] {
    return this.applyNavAccents([
      {
        id: 'account',
        label: this.translateLabel('account.main'),
        faIcon: 'user',
        children: additionalItems,
      },
    ]);
  }

  /**
   * Applique les badges d'alerte sur l'arbre, **en place**.
   *
   * Même classification que la cloche et le panneau (`DEFINITIONS_ALERTES`) : une entrée de menu
   * porte la somme des alertes critiques et à traiter dont l'écran de traitement est sa route —
   * rouge si l'une est critique, orange sinon. L'activité des dernières 24 h n'est jamais comptée.
   * Les droits sont ceux du centre d'alertes : pas de badge pour ce qu'on ne peut pas traiter.
   * Un parent porte la somme de ses enfants, dans la couleur de la plus grave.
   *
   * Partagé par la navbar et la sidebar : c'est ce qui garantit des badges
   * identiques quel que soit le mode de navigation choisi.
   */
  applyNavBadges(items: NavItem[]): void {
    const parRoute = new Map<string, { nombre: number; critique: boolean }>();
    for (const alerte of this.alertesOfficine.alertesATraiter()) {
      const route = alerte.lien?.route[0];
      if (!route) continue;
      const cumul = parRoute.get(route) ?? { nombre: 0, critique: false };
      cumul.nombre += alerte.nombre;
      cumul.critique ||= alerte.gravite === 'CRITIQUE';
      parRoute.set(route, cumul);
    }
    this.applyBadgesRecursively(items, parRoute);
  }

  /**
   * Check if user has any of the specified authorities
   */
  hasAnyAuthority(authorities: string[] | string, userAuthorities: string[]): boolean {
    if (!Array.isArray(authorities)) {
      authorities = [authorities];
    }
    return userAuthorities.some((authority: string) => authorities.includes(authority));
  }

  private applyBadgesRecursively(items: NavItem[], parRoute: Map<string, { nombre: number; critique: boolean }>): void {
    for (const item of items) {
      if (item.children?.length) {
        this.applyBadgesRecursively(item.children, parRoute);
        const total = item.children.reduce((sum, c) => sum + (c.badge ?? 0), 0);
        // La couleur du parent est celle de la plus grave de ses alertes, et non « danger »
        // par principe : une rubrique dont le seul compteur est une facture echue s'affichait
        // en rouge, alors que l'ecran vise, lui, la signale en orange. La rubrique disait donc
        // une urgence que le detail dementait.
        const urgent = item.children.some(c => (c.badge ?? 0) > 0 && (c.badgeSeverity ?? 'danger') === 'danger');
        item.badge = total > 0 ? total : undefined;
        item.badgeSeverity = total > 0 ? (urgent ? 'danger' : 'warning') : undefined;
      } else if (item.routerLink && parRoute.has(item.routerLink)) {
        const cumul = parRoute.get(item.routerLink)!;
        item.badge = cumul.nombre;
        item.badgeSeverity = cumul.critique ? 'danger' : 'warning';
      } else {
        item.badge = undefined;
        item.badgeSeverity = undefined;
      }
    }
  }

  /** Mappe récursivement les INavNode → NavItem. */
  private mapNodesToNavItems(nodes: INavNode[]): NavItem[] {
    return nodes
      .filter(n => n.permissions?.canDisplay !== false)
      .filter(n => n.targetType !== 'SECTION' && n.targetType !== 'ACTION' && n.targetType !== 'WIDGET')
      .sort((a, b) => a.ordre - b.ordre)
      .map(n => {
        const perimesCount = n.code === 'peremptions' ? this.peremptionAlertService.urgentCount() : 0;

        const children = n.children?.length ? this.mapNodesToNavItems(n.children) : undefined;
        return {
          id: n.code || navItemIdFromLabel(n.libelle),
          label: n.libelle,
          routerLink: n.targetType === 'ROUTE' ? n.routerLink : undefined,
          faIcon: this.primeIconToFa(n.icon) as IconProp,
          badge: perimesCount || undefined,
          badgeSeverity: perimesCount > 0 ? 'danger' : undefined,
          children: children?.length ? children : undefined,
        } as NavItem;
      });
  }

  /**
   * Construit le menu Compte (toujours présent, non issu du NavStore). `fromStore` : entrées
   * nav_item rangées ici (cf. ACCOUNT_MENU_CODES), placées en tête, droits déjà appliqués.
   */
  private buildAccountMenu(options: NavigationOptions, fromStore: NavItem[] = []): NavItem {
    const accountChildren: NavItem[] = [
      ...fromStore,
      {
        id: 'account.settings',
        label: this.translateLabel('account.settings'),
        routerLink: '/account/settings',
        faIcon: 'wrench',
      },
      {
        id: 'account.cash-register',
        label: this.translateLabel('account.cashRegister'),
        routerLink: '/my-cash-register',
        faIcon: faCashRegister,
      },
      {
        id: 'account.password',
        label: this.translateLabel('account.password'),
        routerLink: '/account/password',
        faIcon: 'lock',
      },
    ];
    if (options.additionalAccountMenuItems) {
      accountChildren.push(...options.additionalAccountMenuItems);
    }
    return {
      id: 'account',
      label: this.translateLabel('account.main'),
      faIcon: 'user',
      children: accountChildren,
    };
  }

  /** Une teinte distincte par entrée de premier niveau ; les sous-entrées reprennent celle du parent. */
  private applyNavAccents(items: NavItem[]): NavItem[] {
    const paint = (nodes: NavItem[] | undefined, accent: string): void =>
      nodes?.forEach(node => {
        node.accent = accent;
        paint(node.children, accent);
      });
    items.forEach((item, index) => {
      const accent = NAV_ACCENTS[index % NAV_ACCENTS.length];
      item.accent = accent;
      paint(item.children, accent);
    });
    return items;
  }

  private translateLabel(key: string): string {
    return this.translate.instant(`global.menu.${key}`);
  }

  /** Table de correspondance PrimeIcons → FontAwesome. */
  private primeIconToFa(primeIcon?: string): IconProp {
    const map: Record<string, IconProp> = {
      // Navigation & listes
      'fa-solid fa-list': faThList,
      'fa-solid fa-align-justify': faAlignJustify,
      'fa-solid fa-table-cells-large': faTableCells,
      'fa-solid fa-table': faTable,
      'fa-solid fa-sitemap': faSitemap,
      // Ventes & caisse
      'fa-solid fa-bag-shopping': faShoppingBag,
      'fa-solid fa-cart-shopping': faShoppingCart,
      'fa-solid fa-shop': faStore,
      'fa-solid fa-wallet': faWallet,
      'fa-solid fa-coins': faCoins,
      'fa-solid fa-money-bill': faMoneyBill,
      'fa-solid fa-dollar-sign': faDollarSign,
      'fa-solid fa-credit-card': faCreditCard,
      'fa-solid fa-calculator': faCalculator,
      'fa-solid fa-percent': faPercent,
      // Stock & livraison
      'fa-solid fa-truck': faTruck,
      'fa-solid fa-paper-plane': faShippingFast,
      'fa-solid fa-box': faBoxOpen,
      // Fichiers & documents
      'fa-solid fa-file-pdf': faFileInvoice,
      'fa-solid fa-file-pen': faFilePen,
      'fa-solid fa-file-circle-plus': faFileCirclePlus,
      'fa-solid fa-file-circle-minus': faFileAlt,
      'fa-solid fa-clipboard': faClipboardList,
      // Temps & état
      'fa-solid fa-clock': faClock,
      'fa-solid fa-calendar-xmark': faCalendarTimes,
      'fa-solid fa-clock-rotate-left': faClock,
      'fa-solid fa-bookmark': faBookmark,
      // Actions & contrôles
      'fa-solid fa-arrows-rotate': faArrowsRotate,
      'fa-solid fa-rotate-left': faRotateLeft,
      'fa-solid fa-arrow-rotate-left': faRotateLeft,
      'fa-solid fa-arrows-left-right': faArrowsAltH,
      'fa-solid fa-arrow-down-wide-short': faSortAmountDown,
      'fa-solid fa-sliders': faSlidersH,
      'fa-solid fa-trash': faTrash,
      'fa-solid fa-lock': faLock,
      // Personnes & organisations
      'fa-solid fa-users': faUsers,
      'fa-solid fa-user': faUsers,
      'fa-solid fa-building': faBuilding,
      'fa-solid fa-shield': faShield,
      // Référentiel
      'fa-solid fa-book': faBook,
      'fa-solid fa-tags': faTags,
      'fa-solid fa-star': faStar,
      'fa-solid fa-lightbulb': faLightbulb,
      // Rapports
      'fa-solid fa-chart-bar': faChartBar,
      'fa-solid fa-chart-line': faChartBar,
      // Admin & config
      'fa-solid fa-gear': faCog,
      'fa-solid fa-gears': faCogs,
      'fa-solid fa-desktop': faDesktop,
      // Alertes
      'fa-solid fa-triangle-exclamation': faExclamationTriangle,
      // Flux
      'fa-solid fa-bars-staggered': faStream,
      'fa-solid fa-sd-card': faSdCard,
    };
    return (primeIcon && map[primeIcon]) || (faCog as IconProp);
  }
}
