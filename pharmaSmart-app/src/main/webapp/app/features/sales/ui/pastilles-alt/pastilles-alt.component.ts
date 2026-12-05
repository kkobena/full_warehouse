import { ChangeDetectionStrategy, Component, DestroyRef, DOCUMENT, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { fromEvent, merge } from 'rxjs';
import { PastillesAltService } from '../../data-access/services/pastilles-alt.service';

/** Délai d'appui sur Alt avant d'afficher : Alt + P tapé d'un trait ne fait rien clignoter. */
export const DELAI_PASTILLES_MS = 300;

/**
 * Couche des pastilles Alt, posée une fois par écran (`sales-home`). Alt maintenu seul → les pastilles
 * apparaissent ; Alt relâché, une autre touche, ou la fenêtre qui perd le focus → elles disparaissent.
 *
 * Les pastilles sont en position fixe, au-dessus de tout : rien ne bouge dans la page.
 */
@Component({
  selector: 'app-pastilles-alt',
  template: `
    @for (p of pastilles.pastilles(); track $index) {
      <kbd [style.left.px]="p.x" [style.top.px]="p.y" aria-hidden="true" class="pastille-alt">{{ p.touche }}</kbd>
    }
  `,
  styles: `
    .pastille-alt {
      position: fixed;
      z-index: 2000;
      min-width: 1.4rem;
      padding: 0.1rem 0.35rem;
      font-family: inherit;
      font-size: 0.8rem;
      font-weight: 700;
      line-height: 1.2;
      text-align: center;
      color: #fff;
      background-color: var(--bs-dark, #212529);
      border: 1px solid rgba(255, 255, 255, 0.6);
      border-radius: var(--bs-border-radius-sm);
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.35);
      transform: translate(-40%, -50%);
      pointer-events: none;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PastillesAltComponent {
  protected readonly pastilles = inject(PastillesAltService);
  private minuterie: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    const document = inject(DOCUMENT);
    const fenetre = document.defaultView!;

    fromEvent<KeyboardEvent>(fenetre, 'keydown', { capture: true })
      .pipe(takeUntilDestroyed())
      .subscribe(event => {
        if (event.key === 'Alt' && !event.ctrlKey && !event.shiftKey && !event.metaKey) {
          if (!event.repeat && this.minuterie === null) {
            this.minuterie = setTimeout(() => {
              this.minuterie = null;
              this.pastilles.afficher();
            }, DELAI_PASTILLES_MS);
          }
          return;
        }
        // Alt + lettre (ou toute autre touche) : le raccourci part, les pastilles s'effacent.
        this.arreter();
      });

    fromEvent<KeyboardEvent>(fenetre, 'keyup', { capture: true })
      .pipe(takeUntilDestroyed())
      .subscribe(event => {
        if (event.key !== 'Alt') {
          return;
        }
        if (this.pastilles.pastilles().length) {
          // Relâcher Alt seul donne le focus au menu du navigateur : pas après avoir consulté les pastilles.
          event.preventDefault();
        }
        this.arreter();
      });

    merge(fromEvent(fenetre, 'blur'), fromEvent(document, 'visibilitychange'))
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.arreter());

    inject(DestroyRef).onDestroy(() => this.arreter());
  }

  private arreter(): void {
    if (this.minuterie !== null) {
      clearTimeout(this.minuterie);
      this.minuterie = null;
    }
    this.pastilles.masquer();
  }
}
