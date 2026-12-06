import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import { AbilityService } from 'app/core/auth/ability.service';
import { AccountService } from 'app/core/auth/account.service';
import { Authority } from 'app/config/authority.constants';
import { CIBLES_DETAIL, CibleDetail, construireLienDetail, PeriodeDetail } from './cibles-detail';

/**
 * Lien « Détail » d'une carte ou d'une tuile : mène à l'écran qui explique le chiffre, sur la même période. Absent si
 * l'utilisateur ne peut pas ouvrir cet écran — un lien vers un refus n'explique rien.
 */
@Component({
  selector: 'app-lien-detail',
  imports: [RouterLink, NgbTooltip],
  template: `
    @if (autorise()) {
      <a
        [attr.aria-label]="libelle()"
        [class.lien-detail--compact]="compact()"
        [ngbTooltip]="libelle()"
        [openDelay]="300"
        [queryParams]="lien().queryParams"
        [routerLink]="lien().route"
        class="lien-detail"
        container="body"
      >
        @if (!compact()) {
          <span>Détail</span>
        }
        <i aria-hidden="true" class="fa-solid fa-arrow-trend-up"></i>
      </a>
    }
  `,
  styleUrl: './lien-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LienDetailComponent {
  readonly cible = input.required<CibleDetail>();
  /** Période affichée ; ignorée par une cible qui ne la lit pas (encours, photographie du jour). */
  readonly periode = input<PeriodeDetail | null | undefined>(null);
  /** Icône seule (bandeau de chiffres, en-tête de tuile) ; sinon « Détail » écrit. */
  readonly compact = input(false);

  protected readonly libelle = computed(() => CIBLES_DETAIL[this.cible()].libelle);
  protected readonly lien = computed(() => construireLienDetail(this.cible(), this.periode()));
  protected readonly autorise = computed(
    () =>
      this.account.hasAnyAuthority(Authority.ADMIN) ||
      CIBLES_DETAIL[this.cible()].droits.every(droit => this.ability.can(droit.action, droit.sujet)),
  );

  private readonly ability = inject(AbilityService);
  private readonly account = inject(AccountService);
}
