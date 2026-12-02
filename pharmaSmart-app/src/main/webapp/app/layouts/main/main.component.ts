import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  OnInit,
  Renderer2,
  RendererFactory2,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterOutlet } from '@angular/router';
import { LangChangeEvent, TranslateService } from '@ngx-translate/core';
import { CommonModule } from '@angular/common';
import { fromEvent } from 'rxjs';
import { filter } from 'rxjs/operators';
import dayjs from 'dayjs/esm';

import { AccountService } from 'app/core/auth/account.service';
import { AppPageTitleStrategy } from 'app/app-page-title-strategy';
import '@angular/common/locales/global/fr';
import { LayoutService } from '../../core/config/layout.service';
import { BackendSplashComponent } from 'app/shared/backend-splash/backend-splash.component';
import { TitlebarComponent } from 'app/shared/titlebar/titlebar.component';
import { SetupWizardComponent } from 'app/core/setup/setup-wizard.component';
import { ToastHostComponent } from 'app/shared/ui/toast-host/toast-host.component';
import { LicenseBannerComponent } from 'app/layouts/license-banner/license-banner.component';
import { PanneauAlertesComponent } from 'app/shared/alertes/panneau-alertes.component';
import { LicenseService } from 'app/core/license/license.service';
import { TauriPrinterService } from '../../shared/services/tauri-printer.service';
import { PeremptionAlertService } from '../../shared/services/peremption-alert.service';

@Component({
  selector: 'app-main',
  templateUrl: './main.component.html',
  styleUrl: './main.component.scss',
  providers: [AppPageTitleStrategy],
  imports: [
    RouterOutlet,
    CommonModule,
    BackendSplashComponent,
    TitlebarComponent,
    SetupWizardComponent,
    ToastHostComponent,
    LicenseBannerComponent,
    PanneauAlertesComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.tauri-mode]': 'isTauriMode()' },
})
export default class MainComponent implements OnInit {
  readonly isTauriMode = signal(false);
  protected readonly layoutService = inject(LayoutService);
  protected readonly licenseService = inject(LicenseService);
  private readonly renderer: Renderer2;
  private readonly router = inject(Router);
  private readonly appPageTitleStrategy = inject(AppPageTitleStrategy);
  private readonly accountService = inject(AccountService);
  private readonly translateService = inject(TranslateService);
  private readonly rootRenderer = inject(RendererFactory2);
  private readonly tauriPrinterService = inject(TauriPrinterService);
  private readonly peremptionAlertService = inject(PeremptionAlertService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly ALERT_INTERVAL_MS = 15 * 60 * 1000; // 15 minutes
  private readonly LICENSE_REFRESH_INTERVAL_MS = 60 * 60 * 1000; // 1 heure
  private hautChrome = '';

  constructor() {
    this.renderer = this.rootRenderer.createRenderer(document.querySelector('html'), null);
    this.isTauriMode.set(this.tauriPrinterService.isRunningInTauri());

    // À la connexion, pas au démarrage : avant, l'appel partait depuis l'écran de connexion, prenait un 401, et le
    // badge « Gestion Péremptions » restait à zéro jusqu'au tour suivant, quinze minutes plus tard.
    const compte = this.accountService.trackCurrentAccount();
    effect(() => {
      if (compte() !== null) {
        untracked(() => this.peremptionAlertService.fetchAlerts());
      }
    });

    /** Alt+V → Nouvelle Vente  */
    fromEvent<KeyboardEvent>(window, 'keydown')
      .pipe(
        filter(e => e.altKey && e.key.toLowerCase() === 'v'),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe(e => {
        e.preventDefault();
        void this.router.navigate(['/sales-home']);
      });

    afterNextRender(() => this.suivreHauteurChrome());
  }

  /**
   * Publie le bas de la barre de navigation dans `--pharma-haut-chrome` : c'est là que s'arrêtent
   * les barres d'outils collantes des écrans (`toolbar.component.scss`).
   *
   * La valeur n'est pas fixe — la barre se replie sous `xl`, descend de 32 px sous Tauri, et le mode
   * sidebar n'en affiche aucune : elle est mesurée, et suivie par un observateur de taille. On
   * n'écrit que sur changement, pour qu'une mesure ne puisse pas se rappeler elle-même.
   */
  private suivreHauteurChrome(): void {
    const poser = (): void => {
      const barre = document.querySelector('.sticky-navbar');
      const bas = `${barre ? barre.getBoundingClientRect().bottom : 0}px`;
      if (bas !== this.hautChrome) {
        this.hautChrome = bas;
        document.documentElement.style.setProperty('--pharma-haut-chrome', bas);
      }
    };

    poser();
    const observateur = new ResizeObserver(() => poser());
    observateur.observe(document.body);
    this.destroyRef.onDestroy(() => observateur.disconnect());
  }

  ngOnInit(): void {
    this.accountService.identity().subscribe();

    this.translateService.onLangChange.subscribe((langChangeEvent: LangChangeEvent) => {
      this.appPageTitleStrategy.updateTitle(this.router.routerState.snapshot);
      dayjs.locale(langChangeEvent.lang);
      this.renderer.setAttribute(document.querySelector('html'), 'lang', langChangeEvent.lang);
    });

    setInterval(() => {
      if (this.accountService.isAuthenticated()) {
        this.peremptionAlertService.fetchAlerts();
      }
    }, this.ALERT_INTERVAL_MS);
    this.licenseService.load().subscribe(() => this.appPageTitleStrategy.updateTitle(this.router.routerState.snapshot));
    setInterval(() => this.licenseService.load().subscribe(), this.LICENSE_REFRESH_INTERVAL_MS);
  }
}
