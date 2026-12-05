import { DestroyRef, Directive, ElementRef, inject, input, OnInit } from '@angular/core';
import { PastillesAltService } from '../../data-access/services/pastilles-alt.service';

/**
 * Marque l'élément qu'un raccourci Alt + touche déclenche : tant qu'Alt est maintenu, sa lettre s'affiche
 * dessus (`app-pastilles-alt`). Ne gère PAS la touche — le raccourci doit déjà exister.
 *
 * @example <app-button appPastilleAlt="F" label="Finaliser" … />
 */
@Directive({ selector: '[appPastilleAlt]' })
export class PastilleAltDirective implements OnInit {
  readonly appPastilleAlt = input.required<string>();

  private readonly element: HTMLElement = inject(ElementRef<HTMLElement>).nativeElement;
  private readonly pastilles = inject(PastillesAltService);
  private readonly destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    this.pastilles.enregistrerCible(this.element, this.appPastilleAlt());
    this.destroyRef.onDestroy(() => this.pastilles.retirerCible(this.element));
  }
}
