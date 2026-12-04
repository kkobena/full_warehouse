import {
  Component,
  DestroyRef,
  ElementRef,
  effect,
  inject,
  Injector,
  input,
  isDevMode,
  OnDestroy,
  OnInit,
  output,
  signal,
  viewChild,
  ChangeDetectionStrategy,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { APPEND_TO, PRODUIT_COMBO_MIN_LENGTH } from '../../../../shared/constants/pagination.constants';
import { ProduitSearch } from '../../../../shared/model';
import { ProduitService } from '../../../../entities/produit/produit.service';
import { catchError, debounceTime, EMPTY, filter, map, Observable, of, Subject, Subscription, switchMap } from 'rxjs';
import { HttpResponse } from '@angular/common/http';
import { ScanDetectorService, ScanEvent } from '../../../../shared/scan-detector.service';
import { GlobalScannerService } from '../../../../shared/global-scanner.service';
import { CommonModule } from '@angular/common';
import { SalesScannerService } from '../../data-access/services/sales-scanner.service';
import { FloatLabelComponent, SelectSearchComponent } from '../../../../shared/ui';
import { NotificationService } from '../../../../shared/services/notification.service';
import { ProduitBadgesComponent } from '../produit-badges/produit-badges.component';

/**
 * Composant de recherche produit avec scanner intégré
 *
 * Version adaptée de ProduitSearchAutocompleteScannerComponent pour le nouveau système
 * Fonctionnalités:
 * - Recherche produit par libellé/code
 * - Scanner de code-barres intégré
 * - Détection automatique scan vs recherche manuelle
 * - Affichage stock et prix
 */
@Component({
  selector: 'app-product-search',
  templateUrl: './product-search.component.html',
  styleUrls: ['./product-search.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SelectSearchComponent, FormsModule, FloatLabelComponent, TranslatePipe, CommonModule, ProduitBadgesComponent],
})
export class ProductSearchComponent implements OnInit, OnDestroy {
  // ViewChild
  private readonly produitboxCmp = viewChild.required('produitbox', { read: SelectSearchComponent });
  private readonly produitboxEl = viewChild.required('produitbox', { read: ElementRef<HTMLElement> });

  // Inputs
  autofocus = input<boolean>(true);
  showClear = input<boolean>(true);
  pageSize = input<number>(10);
  storageId = input<number | null>(null);
  style = input<{}>({ width: '100%' });
  enableScanner = input<boolean>(true);
  disabled = input<boolean>(false);

  // Outputs
  productSelected = output<ProduitSearch | null>();
  productScanned = output<ProduitSearch>();
  onKeyEnter = output<boolean>();
  onBarcodeScanned = output<string>();
  /** Un code scanné qui ne désigne aucun article : peut-être l'étiquette d'un pack. */
  codeInconnu = output<string>();

  // State
  produits = signal<ProduitSearch[]>([]);
  selectProduit = signal<ProduitSearch | null>(null);
  /** Vrai quand la dernière recherche manuelle a échoué (réseau, serveur) : un état différent d'« aucun résultat ». */
  erreurRecherche = signal(false);
  private derniereAlerteRecherche = 0;
  private _produitSelected = signal<ProduitSearch | null>(null);

  // Constants
  protected readonly PRODUIT_COMBO_MIN_LENGTH = PRODUIT_COMBO_MIN_LENGTH;
  protected readonly APPEND_TO = APPEND_TO;

  // Services
  private readonly produitService = inject(ProduitService);
  private readonly scanDetectorService = inject(ScanDetectorService);
  private readonly globalScanner = inject(GlobalScannerService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly notificationService = inject(NotificationService);
  /**
   * SalesScannerService fourni par SalesHomeComponent (parent dans la hiérarchie DI).
   * null si le composant est utilisé hors du contexte vente.
   */

  private readonly salesScanner: SalesScannerService | null = inject(SalesScannerService as any, {
    optional: true,
  }) as SalesScannerService | null;
  private readonly searchTrigger$ = new Subject<string>();
  /**
   * Passé à `[typeahead]` de `app-select-search` dans le seul but d'être « observé » :
   * ng-select désactive alors son propre filtrage client (par `bindLabel`), qui sinon
   * masquait les résultats retournés par le backend sur un code CIP (le texte tapé ne
   * matche pas `libelle`). La recherche réelle continue de passer par `searchTrigger$`
   * via `(searched)` → `searchFn()`, seul canal qui respecte `PRODUIT_COMBO_MIN_LENGTH`.
   */
  protected readonly typeaheadSink$ = new Subject<string>();

  // Scanner state
  private readonly isScanning = signal(false);
  private readonly isManualSearching = signal(false);
  private manualSearchTimeout: ReturnType<typeof setTimeout> | null = null;
  private keydownListener?: (event: KeyboardEvent) => void;
  private animationFrameId: number | null = null;
  private scanSubscription?: Subscription;

  constructor() {
    // Une seule recherche à la fois : `switchMap` abandonne la précédente. Sans lui, la réponse lente
    // à « doli » pouvait arriver après celle de « doliprane », écraser la liste et même déclencher
    // une sélection automatique sur un résultat périmé.
    this.searchTrigger$
      .pipe(
        debounceTime(300),
        switchMap(search => this.chargerProduits(search)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(({ search, res }) => this.appliquerResultats(search, res));
    this.typeaheadSink$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
  }

  get produitSelected(): ProduitSearch | null {
    return this._produitSelected();
  }

  set produitSelected(value: any) {
    if (typeof value === 'string') {
      return;
    }
    if (this.isScanning()) {
      if (isDevMode()) {
        console.debug('[Scanner] Setter bloqué pendant le scan');
      }
      return;
    }
    if (this._produitSelected() !== value) {
      this._produitSelected.set(value as ProduitSearch | null);
    }
  }

  ngOnInit(): void {
    if (this.enableScanner()) {
      this.setupBarcodeScanner();
    }

    if (this.autofocus()) {
      this.getFocus();
    }

    // Watch for changes in enableScanner
    effect(
      () => {
        const enabled = this.enableScanner();
        if (enabled && !this.keydownListener) {
          this.setupBarcodeScanner();
        } else if (!enabled && this.keydownListener) {
          this.removeBarcodeScanner();
          this.isScanning.set(false);
          this.stopInputClearLoop();
        }
      },
      { injector: this.injector },
    );
  }

  ngOnDestroy(): void {
    this.removeBarcodeScanner();
    this.stopInputClearLoop();
    this.scanSubscription?.unsubscribe();
    if (this.manualSearchTimeout) {
      clearTimeout(this.manualSearchTimeout);
      this.manualSearchTimeout = null;
    }
  }

  // ===== Event Handlers =====

  searchFn(term: string): void {
    // Si le scanner local est désactivé et qu'un scan global est en cours,
    // ne pas déclencher la recherche autocomplete (les caractères viennent du scanner)
    if (!this.enableScanner() && this.globalScanner.isScanActive()) {
      return;
    }

    // Abort scan if user is manually searching
    if (this.isScanning()) {
      this.isScanning.set(false);
      this.stopInputClearLoop();
    }

    this.isManualSearching.set(true);

    if (this.manualSearchTimeout) {
      clearTimeout(this.manualSearchTimeout);
    }
    this.manualSearchTimeout = setTimeout(() => {
      this.isManualSearching.set(false);
      this.manualSearchTimeout = null;
    }, 600);

    this.searchTrigger$.next(term);
  }

  onSelect(): void {
    const selected = this.produitSelected;
    this.selectProduit.set(selected);
    this.productSelected.emit(selected);
  }

  onKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Enter') {
      // Si un scan global est en cours, laisser l'événement propager au scanner
      if (!this.enableScanner() && this.globalScanner.isScanActive()) {
        return;
      }

      // Vérifier si le champ est vide en utilisant selectProduit (signal lié au modèle)
      const selected = this.selectProduit();
      const isEmpty = selected === null || selected === undefined;

      if (isEmpty) {
        this.onKeyEnter.emit(true);
        event.preventDefault();
        event.stopPropagation();
      }
    }
  }

  onNgModelChange(value: ProduitSearch | null): void {
    if (this.isScanning()) {
      return;
    }
    this.produitSelected = value;
  }

  // ===== Public Methods =====

  /** Affiche un produit choisi hors du champ (re-délivrance depuis la fiche client). */
  afficher(produit: ProduitSearch): void {
    this.produits.set([produit]);
    this._produitSelected.set(produit);
    this.selectProduit.set(produit);
  }

  getFocus(): void {
    requestAnimationFrame(() => {
      const el = this.produitboxEl()?.nativeElement.querySelector('input');

      if (el) {
        el.focus();
        el.select();
      }

      const cmp = this.produitboxCmp();
      if (cmp) {
        cmp.close();
        setTimeout(() => cmp.close(), 50);
      }
    });
  }

  reset(): void {
    this.isScanning.set(false);
    this.isManualSearching.set(false);
    if (this.manualSearchTimeout) {
      clearTimeout(this.manualSearchTimeout);
      this.manualSearchTimeout = null;
    }
    this.stopInputClearLoop();
    this.produits.set([]);
    this._produitSelected.set(null);
    this.selectProduit.set(null);

    const cmp = this.produitboxCmp();
    if (cmp) {
      cmp.close();
      setTimeout(() => cmp.close(), 100);
    }

    const inputEl = this.produitboxEl()?.nativeElement.querySelector('input');
    if (inputEl) {
      inputEl.value = '';
    }
  }

  // ===== Scanner Logic =====

  private setupBarcodeScanner(): void {
    // En mode SERIAL (scanner USB CDC via Tauri), aucune frappe clavier n'est générée
    // par la douchette → le scan local est inutile et doit rester inactif.
    if (this.salesScanner?.scannerMode() === 'SERIAL') {
      return;
    }

    this.scanSubscription?.unsubscribe();

    this.scanSubscription = this.scanDetectorService.onScanEvent$
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        filter((event: ScanEvent) => event.type === 'start' || event.type === 'complete' || event.type === 'reset'),
      )
      .subscribe((event: ScanEvent) => {
        if (event.type === 'start') {
          this.onScanStart();
        } else if (event.type === 'complete' && event.code) {
          this.onScanComplete(event.code);
        } else if (event.type === 'reset') {
          // Scan détecté (frappe rapide) puis abandonné côté service sans code valide :
          // sans ce cas, `isScanning` restait bloqué à `true` et la boucle de nettoyage
          // vidait le champ en continu, rendant la saisie manuelle impossible en vente.
          this.isScanning.set(false);
          this.stopInputClearLoop();
        }
      });

    // Une douchette envoie ses caractères là où est le focus, et le détecteur la reconnaît à
    // sa VITESSE : une saisie humaine rapide lui ressemble. On ne le nourrit donc que si la
    // frappe ne vise AUCUN champ, ou vise la recherche produit — les deux seules situations
    // où l'on scanne réellement. Sans cette règle, taper vite un numéro de bon ou un montant
    // déclenchait « Produit non trouvé : … » et un bip d'erreur.
    const vientDUneModale = (event: KeyboardEvent): boolean => {
      const cible = event.target as HTMLElement | null;
      if (!cible) {
        return false;
      }
      if (cible.closest('.modal, .modal-content')) {
        return true;
      }
      const estUnChamp = cible instanceof HTMLInputElement || cible instanceof HTMLTextAreaElement || cible.isContentEditable;
      return estUnChamp && cible.id !== 'produitbox';
    };
    this.keydownListener = (event: KeyboardEvent) => {
      if (vientDUneModale(event)) {
        return;
      }
      this.scanDetectorService.keyPressed(event.key);
    };

    document.addEventListener('keydown', this.keydownListener, true);
  }

  private onScanStart(): void {
    const isOpen = this.produitboxCmp()?.isOpen();
    if (this.isManualSearching() || isOpen) {
      return;
    }
    this.isScanning.set(true);
    this.clearInputValue();
    this.startInputClearLoop();
  }

  private onScanComplete(scannedCode: string): void {
    const isOpen = this.produitboxCmp()?.isOpen();
    if (this.isManualSearching() || isOpen) {
      this.isScanning.set(false);
      this.stopInputClearLoop();
      return;
    }

    this.stopInputClearLoop();
    this.clearInputValue();

    this.onBarcodeScanned.emit(scannedCode);
    this.searchByBarcode(scannedCode);

    setTimeout(() => {
      this.isScanning.set(false);
    }, 400);
  }

  private clearInputValue(): void {
    const inputEl = this.produitboxEl()?.nativeElement.querySelector('input');
    if (inputEl) {
      inputEl.value = '';
    }
  }

  /**
   * Garde-fou défensif : quel que soit l'état du détecteur de scan, cette boucle ne
   * doit jamais tourner indéfiniment — un vrai scan dure quelques centaines de ms.
   * Sans cette limite, un scénario non couvert côté service de détection (frappe
   * considérée à tort comme un scan qui ne se termine jamais) bloque la saisie
   * manuelle jusqu'au rechargement de la page.
   */
  private startInputClearLoop(): void {
    const startedAt = Date.now();
    const maxDurationMs = 2000;
    const clearLoop = () => {
      if (!this.isScanning() || Date.now() - startedAt > maxDurationMs) {
        this.isScanning.set(false);
        return;
      }
      this.clearInputValue();
      this.animationFrameId = requestAnimationFrame(clearLoop);
    };
    this.animationFrameId = requestAnimationFrame(clearLoop);
  }

  private stopInputClearLoop(): void {
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
  }

  private removeBarcodeScanner(): void {
    this.scanSubscription?.unsubscribe();
    this.scanSubscription = undefined;

    if (this.keydownListener) {
      document.removeEventListener('keydown', this.keydownListener, true);
      this.keydownListener = undefined;
    }

    this.scanDetectorService.forceReset();
  }

  // ===== Backend API =====

  private searchByBarcode(barcode: string): void {
    this.produitService
      .rechercherAuComptoir(
        {
          page: 0,
          size: 1,
          search: barcode,
          storageId: this.storageId(),
        },
        this.storageId() !== null,
      )
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        catchError(err => {
          this.isScanning.set(false);
          this.produits.set([]);
          return of({ body: [] });
        }),
      )
      .subscribe(res => {
        const result = res.body || [];
        if (result.length === 1) {
          const selected = result[0];
          this.produits.set([]);
          this.selectProduit.set(selected);
          this.productScanned.emit(selected);
        } else if (result.length > 1) {
          this.produits.set(result);
          this.selectProduit.set(null);
          this.isScanning.set(false);
        } else {
          this.selectProduit.set(null);
          this.produits.set([]);
          this.isScanning.set(false);
          this.codeInconnu.emit(barcode);
        }
      });
  }

  /** Lance la recherche ; rien si le champ a été vidé entre-temps (reset() après un scan global). */
  private chargerProduits(search: string): Observable<{ search: string; res: HttpResponse<ProduitSearch[]> | null }> {
    if (!this.saisieCourante()) {
      return EMPTY;
    }
    return this.produitService
      .rechercherAuComptoir(
        {
          page: 0,
          size: this.pageSize(),
          search,
          storageId: this.storageId(),
        },
        this.storageId() !== null,
      )
      .pipe(
        map(res => ({ search, res })),
        catchError(() => {
          // « Aucun résultat » est un état normal ; une panne API n'en est pas un : on la dit.
          this.signalerErreurRecherche();
          return of({ search, res: null });
        }),
      );
  }

  private appliquerResultats(search: string, res: HttpResponse<ProduitSearch[]> | null): void {
    // Le champ a pu être vidé pendant la requête (scan, reset) : la réponse n'a plus de destinataire.
    if (!this.saisieCourante()) {
      return;
    }
    if (res === null) {
      this.produits.set([]);
      this.selectProduit.set(null);
      return;
    }
    this.erreurRecherche.set(false);
    const result = res.body || [];
    this.produits.set(result);
    // Sélection automatique SEULEMENT quand le texte est un code exact et unique (voir ci-dessous) ;
    // pour un libellé, l'utilisateur choisit dans le dropdown (évite les sélections involontaires).
    const exact = this.correspondanceExacte(search, result);
    if (exact) {
      this.selectionnerAutomatiquement(exact);
    } else {
      this.selectProduit.set(null);
    }
  }

  /** Texte présent dans le champ ; une chaîne vide quand le champ est vidé (ou absent du DOM). */
  private saisieCourante(): string {
    const inputEl: HTMLInputElement | null | undefined = this.produitboxEl()?.nativeElement.querySelector('input');
    // Sans champ dans le DOM (tests, rendu différé), on ne bloque pas la recherche.
    return inputEl ? inputEl.value.trim() : ' ';
  }

  private signalerErreurRecherche(): void {
    this.erreurRecherche.set(true);
    // Une frappe lance une recherche par caractère : une alerte par tranche de 5 s suffit.
    const maintenant = Date.now();
    if (maintenant - this.derniereAlerteRecherche > 5000) {
      this.derniereAlerteRecherche = maintenant;
      this.notificationService.error('La recherche de produit a échoué : vérifiez la connexion au serveur.', 'Recherche impossible');
    }
  }

  /**
   * Un code CIP (ou EAN) tapé en entier et qui ne ramène qu'un produit est une réponse sans équivoque :
   * inutile de faire ouvrir le dropdown. Jamais pendant un scan (son flux a son propre chemin) ni si
   * l'utilisateur a continué à taper depuis.
   */
  private correspondanceExacte(recherche: string, resultat: ProduitSearch[]): ProduitSearch | null {
    const terme = (recherche ?? '').trim();
    if (this.isScanning() || resultat.length !== 1 || !/^\d{6,}$/.test(terme)) {
      return null;
    }
    const saisi = this.produitboxEl()?.nativeElement.querySelector('input')?.value?.trim();
    if (saisi !== terme) {
      return null;
    }
    const produit = resultat[0];
    const codes = [
      produit.fournisseurProduit?.codeCip,
      produit.fournisseurProduit?.codeEan,
      produit.codeEanLabo,
      ...(produit.fournisseurs ?? []).flatMap(f => [f.codeCip, f.codeEan]),
    ];
    return codes.some(code => code === terme) ? produit : null;
  }

  private selectionnerAutomatiquement(produit: ProduitSearch): void {
    this.produits.set([produit]);
    this._produitSelected.set(produit);
    this.selectProduit.set(produit);
    this.produitboxCmp()?.close();
    this.productSelected.emit(produit);
  }
}
