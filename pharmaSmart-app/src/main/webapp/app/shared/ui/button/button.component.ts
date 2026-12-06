import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

export type AppButtonSeverity = 'primary' | 'secondary' | 'success' | 'info' | 'warn' | 'danger' | 'help' | 'contrast';

export type AppButtonSize = 'small' | 'normal' | 'large';

/**
 * Bouton du Design System — rend du Bootstrap 5 natif.
 *
 * Les severities PrimeNG sont mappées sur les classes `.btn-*` de Bootstrap. `help` et
 * `contrast` n'existent pas dans Bootstrap : elles sont ajoutées à `$theme-colors`
 * (cf. `content/scss/vendor.scss`), donc `.btn-help` / `.btn-outline-help` sont générées
 * comme les autres, avec leurs états hover/active dérivés.
 *
 * La palette Bootstrap étant alignée sur celle d'Aura (`_pharma-bootstrap-palette.scss`),
 * le rendu reste celui de `p-button` — c'est ce qui permet de migrer écran par écran
 * sans que l'app devienne bicolore.
 *
 * @example
 * <app-button label="Enregistrer" icon="fa-solid fa-floppy-disk" (clicked)="save()" />
 * <app-button icon="fa-solid fa-trash" [iconOnly]="true" severity="danger" ariaLabel="Supprimer" />
 * <app-button label="Annuler" severity="secondary" [text]="true" />
 */
@Component({
  selector: 'app-button',
  host: {
    '[class.d-inline-block]': 'true',
  },
  template: `
    <button
      [type]="type()"
      [class]="buttonClasses()"
      [disabled]="disabled() || loading()"
      [attr.aria-label]="resolvedAriaLabel()"
      [attr.aria-busy]="loading() ? 'true' : null"
      [attr.aria-keyshortcuts]="raccourci() || null"
      [attr.tabindex]="tabIndex()"
      (click)="clicked.emit($event)"
    >
      @if (loading()) {
        <span class="spinner-border spinner-border-sm" aria-hidden="true"></span>
      } @else if (icon() && iconPos() === 'left') {
        <i [class]="'app-btn-icon ' + icon()" aria-hidden="true"></i>
      }

      @if (!iconOnly() && label()) {
        <span class="app-btn-label">{{ label() }}</span>
        @if (raccourci()) {
          <!-- Annoncé par aria-keyshortcuts : la touche ne s'ajoute pas au nom du bouton -->
          <kbd [class.app-btn-raccourci-coin]="raccourciEnCoin()" class="app-btn-raccourci" aria-hidden="true">{{ raccourci() }}</kbd>
        }
      }

      @if (!loading() && icon() && iconPos() === 'right') {
        <i [class]="'app-btn-icon ' + icon()" aria-hidden="true"></i>
      }
    </button>
  `,
  styles: `
    :host([hidden]) {
      display: none !important;
    }

    .app-btn-raccourci {
      padding: 0 0.3em;
      font-family: inherit;
      font-size: 0.75em;
      font-weight: 600;
      line-height: 1.4;
      color: inherit;
      background-color: rgba(var(--bs-emphasis-color-rgb), 0.12);
      border: 1px solid currentColor;
      border-radius: var(--bs-border-radius-sm);
      box-shadow: none;
      opacity: 0.85;
    }

    /* En coin : hors du flux, la touche ne change ni la largeur ni la hauteur du bouton. */
    .app-btn-raccourci-coin {
      position: absolute;
      top: 3px;
      right: 4px;
      padding: 0 0.25em;
      font-size: 0.6rem;
      line-height: 1.25;
      border-width: 1px;
      opacity: 0.75;
      pointer-events: none;
    }

    .app-btn-avec-coin {
      position: relative;
      padding-right: calc(var(--bs-btn-padding-x) + 1.1rem);
    }

    .app-btn-icon-only {
      aspect-ratio: 1;
      padding-inline: var(--bs-btn-padding-y);
    }

    .btn {
      --bs-btn-line-height: inherit;
    }

    .app-btn-normal {
      font-size: inherit;

      --bs-btn-padding-x: 0.625rem;
    }

    .app-btn-raised {
      box-shadow:
        0 3px 1px -2px rgba(0, 0, 0, 0.2),
        0 2px 2px 0 rgba(0, 0, 0, 0.14),
        0 1px 5px 0 rgba(0, 0, 0, 0.12);
    }

    .app-btn-text:hover:not(:disabled) {
      background-color: rgba(var(--bs-emphasis-color-rgb), 0.075);
    }

    :host-context(.input-group) {
      display: flex;
      align-self: stretch;

      .btn {
        height: 100%;
        border-top-left-radius: 0;
        border-bottom-left-radius: 0;
      }
    }

    :host-context(.btn-group) {
      &:not(:first-child) .btn {
        margin-left: calc(var(--bs-border-width, 1px) * -1);
        border-top-left-radius: 0 !important;
        border-bottom-left-radius: 0 !important;
      }

      &:not(:last-child) .btn {
        border-top-right-radius: 0 !important;
        border-bottom-right-radius: 0 !important;
      }

      &:hover,
      &:focus-within {
        z-index: 1;
        position: relative;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ButtonComponent {
  /** `warn` et `contrast` diffèrent entre les deux vocabulaires ; le reste est identique. */
  private static readonly BOOTSTRAP_VARIANT: Record<AppButtonSeverity, string> = {
    primary: 'primary',
    secondary: 'secondary',
    success: 'success',
    info: 'info',
    warn: 'warning',
    danger: 'danger',
    help: 'help',
    contrast: 'contrast',
  };
  /** Libellé affiché. Ignoré si `iconOnly` est actif (mais sert alors de `aria-label` de repli). */
  readonly label = input<string>('');
  /** Classe d'icône, ex. `fa-solid fa-floppy-disk`. */
  readonly icon = input<string>('');
  /** Position de l'icône par rapport au libellé. */
  readonly iconPos = input<'left' | 'right'>('left');
  /** Bouton carré ne montrant que l'icône. Pensez à renseigner `label` ou `ariaLabel`. */
  readonly iconOnly = input<boolean>(false);
  /** Couleur du bouton (vocabulaire PrimeNG). */
  readonly severity = input<AppButtonSeverity>('primary');
  readonly size = input<AppButtonSize>('normal');
  /** Contour coloré sur fond transparent (`.btn-outline-*`). */
  readonly outlined = input<boolean>(false);
  /** Sans fond ni bordure (`.btn-link`). Prioritaire sur `outlined`. */
  readonly text = input<boolean>(false);
  /** Coins entièrement arrondis (`.rounded-pill`). */
  readonly rounded = input<boolean>(false);
  /** Ombre portée, calquée sur l'élévation de `p-button`. */
  readonly raised = input<boolean>(false);
  /** Remplace l'icône par un spinner et désactive le bouton. */
  readonly loading = input<boolean>(false);
  readonly disabled = input<boolean>(false);
  readonly type = input<'button' | 'submit' | 'reset'>('button');
  /**
   * Touche du raccourci clavier qui déclenche le même geste (« F9 »). Affichée après le libellé — c'est
   * ainsi que le caissier la découvre — et exposée par `aria-keyshortcuts`. Le bouton ne gère PAS la
   * touche : l'écran qui l'affiche doit déjà l'écouter. Sans effet visible en `iconOnly` (la mettre
   * alors dans l'infobulle).
   */
  readonly raccourci = input<string>('');

  /**
   * Touche en petit dans le coin haut droit plutôt qu'après le libellé : le bouton garde la taille de son
   * libellé. Pour un groupe étroit, où les boutons doivent rester alignés (actions de la vente).
   */
  readonly raccourciEnCoin = input(false);

  /** Libellé d'accessibilité. Par défaut `label` est utilisé — indispensable en `iconOnly`. */
  readonly ariaLabel = input<string>('');
  /** Classes additionnelles posées sur le `<button>` (ex. `w-100`). */
  readonly buttonClass = input<string>('');
  /** `-1` retire le bouton de l'ordre de tabulation (ex. bouton doublant une ligne focusable). */
  readonly tabIndex = input<number | null>(null);
  readonly clicked = output<MouseEvent>();
  protected readonly buttonClasses = computed(() => {
    const variant = ButtonComponent.BOOTSTRAP_VARIANT[this.severity()];
    const classes = ['btn', 'd-inline-flex', 'align-items-center', 'justify-content-center', 'gap-2'];

    if (this.text()) {
      // `.text-*` porte `!important`, donc l'emporte sur la couleur de `.btn-link`.
      classes.push('btn-link', 'text-decoration-none', 'app-btn-text', `text-${variant}`);
    } else {
      classes.push(this.outlined() ? `btn-outline-${variant}` : `btn-${variant}`);
    }

    if (this.raccourci() && !this.iconOnly()) {
      // Libellé et touche sur une ligne : « En attente F10 » se coupait en deux dans le groupe d'actions.
      classes.push('text-nowrap');
      if (this.raccourciEnCoin()) {
        classes.push('app-btn-avec-coin');
      }
    }

    if (this.size() === 'small') {
      classes.push('btn-sm');
    }
    if (this.size() === 'large') {
      classes.push('btn-lg');
    }
    // Taille normale : on laisse la police du contexte, comme p-button.
    if (this.size() === 'normal') {
      classes.push('app-btn-normal');
    }
    if (this.rounded()) {
      classes.push('rounded-pill');
    }
    if (this.raised()) {
      classes.push('app-btn-raised');
    }
    if (this.iconOnly()) {
      classes.push('app-btn-icon-only');
    }
    if (this.buttonClass()) {
      classes.push(this.buttonClass());
    }

    return classes.join(' ');
  });

  /**
   * Nom accessible du bouton.
   *
   * Le repli sur `label` ne se limite pas au mode `iconOnly` : dans une barre d'outils étroite,
   * le libellé visible est réduit à une largeur NULLE par la mise en page. Il reste dans le DOM
   * mais sort du nom accessible — le bouton devient anonyme pour un lecteur d'écran, et
   * introuvable par son intitulé. Mesuré sur l'écran des différés : largeur 0 à 1280 et 1440 px,
   * 85 px à 1920.
   *
   * Poser systématiquement l'`aria-label` ne nuit pas quand le texte est visible : il lui est
   * alors identique, donc le nom accessible contient bien le libellé visible (WCAG 2.5.3).
   */
  protected readonly resolvedAriaLabel = computed(() => this.ariaLabel() || this.label() || null);
}
