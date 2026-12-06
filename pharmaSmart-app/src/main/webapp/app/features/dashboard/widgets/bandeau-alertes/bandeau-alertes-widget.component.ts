import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AlertesOfficineService } from 'app/shared/alertes/alertes-officine.service';
import { AlerteOfficine } from 'app/shared/alertes/alertes-officine.model';
import { DashboardItem, WidgetComponent } from '../../models/dashboard.model';

/**
 * Compteurs d'alertes en tête de grille : ce qui demande une action, cliquable vers l'écran qui la traite. Même service
 * que la cloche et le panneau : alertes filtrées par les droits, « Tout voir » ouvre le panneau.
 *
 * Mise en forme (Carbon, Atlassian, Material) : surface neutre et accent de couleur plutôt que fond saturé, le chiffre
 * d'abord, et la gravité dite par un groupe titré et une icône, pas par la seule couleur (WCAG 1.4.1). Tient dans une
 * ligne de grille, la hauteur des tableaux de bord déjà enregistrés : les cartes se partagent la largeur, sans retour à
 * la ligne, et défilent horizontalement sur un écran étroit.
 */
@Component({
  selector: 'app-bandeau-alertes-widget',
  imports: [RouterLink, NgTemplateOutlet],
  template: `
    <div class="bandeau" role="group" aria-label="Alertes à traiter">
      @if (critiques().length > 0) {
        <section
          [style.flex-grow]="critiques().length"
          [style.max-width]="largeurMax(critiques().length)"
          class="groupe groupe-critique"
          aria-labelledby="bandeau-critique"
        >
          <h3 class="groupe-titre" id="bandeau-critique">Critique</h3>
          @for (alerte of critiques(); track alerte.code) {
            <ng-container [ngTemplateOutlet]="carte" [ngTemplateOutletContext]="{ $implicit: alerte }" />
          }
        </section>
      }
      @if (aTraiter().length > 0) {
        <section
          [style.flex-grow]="aTraiter().length"
          [style.max-width]="largeurMax(aTraiter().length)"
          class="groupe groupe-a-traiter"
          aria-labelledby="bandeau-a-traiter"
        >
          <h3 class="groupe-titre" id="bandeau-a-traiter">À traiter</h3>
          @for (alerte of aTraiter(); track alerte.code) {
            <ng-container [ngTemplateOutlet]="carte" [ngTemplateOutletContext]="{ $implicit: alerte }" />
          }
        </section>
      }

      @if (alertes.alertesATraiter().length === 0) {
        @if (alertes.disponible() && alertes.charge()) {
          <p class="bandeau-vide">
            <i aria-hidden="true" class="fa-solid fa-circle-check"></i>
            <span><strong>Rien d'urgent</strong> — aucune alerte à traiter pour le moment.</span>
          </p>
        } @else if (!alertes.disponible()) {
          <p class="bandeau-vide bandeau-vide-neutre">Aucune alerte n'est ouverte à votre profil.</p>
        }
      }

      @if (alertes.disponible() && !editMode()) {
        <button (click)="alertes.ouvrirPanneau()" aria-haspopup="dialog" class="tout-voir" type="button">
          Tout voir
          @if (alertes.alertes().length > 0) {
            <span class="tout-voir-nombre">({{ alertes.alertes().length }})</span>
          }
          <i aria-hidden="true" class="fa-solid fa-angle-right"></i>
        </button>
      }
    </div>

    <ng-template #carte let-alerte>
      @if (alerte.lien && !editMode()) {
        <a
          [class]="'carte carte-' + (alerte.gravite === 'CRITIQUE' ? 'critique' : 'a-traiter')"
          [queryParams]="alerte.lien.queryParams"
          [routerLink]="alerte.lien.route"
          [title]="infobulle(alerte)"
        >
          <ng-container [ngTemplateOutlet]="contenu" [ngTemplateOutletContext]="{ $implicit: alerte }" />
          <i aria-hidden="true" class="fa-solid fa-angle-right carte-chevron"></i>
        </a>
      } @else {
        <span
          [class]="'carte carte-statique carte-' + (alerte.gravite === 'CRITIQUE' ? 'critique' : 'a-traiter')"
          [title]="infobulle(alerte)"
        >
          <ng-container [ngTemplateOutlet]="contenu" [ngTemplateOutletContext]="{ $implicit: alerte }" />
        </span>
      }
    </ng-template>

    <ng-template #contenu let-alerte>
      <i aria-hidden="true" [class]="alerte.icone + ' carte-icone'"></i>
      <span class="carte-texte">
        <span class="carte-nombre">{{ alerte.nombre > 9999 ? '9 999+' : alerte.nombre }}</span>
        <span class="carte-mots">
          <span class="carte-libelle">{{ alerte.libelle }}</span>
          <!-- Affiché seulement quand la carte a la place (peu d'alertes) : voir la requête de conteneur. -->
          <span class="carte-detail">{{ alerte.contexte ?? alerte.detail }}</span>
        </span>
      </span>
    </ng-template>
  `,
  styles: `
    :host {
      display: block;
      height: 100%;
      --bandeau-critique: var(--bs-danger);
      --bandeau-a-traiter: var(--bs-warning-text-emphasis, #997404);
      --bandeau-a-traiter-accent: var(--bs-warning);
    }

    .bandeau {
      display: flex;
      align-items: stretch;
      gap: 0.75rem;
      height: 100%;
      /* Aucun blanc en plus de l'espacement de la grille : le bandeau est à la même distance de ses voisins que les tuiles */
      padding: 0;
      overflow-x: auto;
      overflow-y: hidden;
      scrollbar-width: thin;
    }

    /* Un groupe par gravité ; flex-grow = son nombre de cartes (gabarit), pour que toutes aient la même largeur. */
    .groupe {
      display: flex;
      flex-basis: 0;
      align-items: stretch;
      gap: 0.5rem;
      min-width: 0;
    }
    .groupe-a-traiter {
      padding-left: 0.75rem;
      border-left: 1px solid var(--bs-border-color);
    }

    /*
     * Titre de groupe vertical : il nomme la gravité sans coûter une ligne de hauteur. Posé sur le fond de la page,
     * il a sa propre bande teintée, comme les cartes ont leur fond : sans elle, il s'y fondait.
     */
    .groupe-titre {
      align-self: center;
      margin: 0;
      /* À l'horizontale : la tuile (une ligne de 40 px) est trop basse pour un titre vertical. */
      padding: 0.125rem 0.375rem;
      text-align: center;
      white-space: nowrap;
      font-size: 0.625rem;
      font-weight: 800;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      border-radius: var(--bs-border-radius-sm);
      color: var(--bs-secondary-color);
    }
    .groupe-critique .groupe-titre {
      background: var(--bs-danger-bg-subtle);
      color: var(--bs-danger-text-emphasis);
    }
    .groupe-a-traiter .groupe-titre {
      background: var(--bs-warning-bg-subtle);
      color: var(--bs-warning-text-emphasis);
    }

    .carte {
      position: relative;
      display: flex;
      flex: 1 1 0;
      align-items: center;
      gap: 0.625rem;
      min-width: 9.5rem;
      /* Une carte seule ne s'étire pas sur toute la largeur : au-delà, la place ne dit rien de plus. */
      max-width: 30rem;
      padding: 0.125rem 1.5rem 0.125rem 0.625rem;
      container-type: inline-size;
      border: 1px solid var(--bs-border-color);
      border-left: 3px solid var(--carte-accent);
      border-radius: var(--bs-border-radius);
      background: var(--bs-body-bg);
      color: var(--bs-body-color);
      text-decoration: none;
      transition:
        background-color 0.15s ease,
        border-color 0.15s ease;
    }
    .carte-critique {
      --carte-accent: var(--bandeau-critique);
      --carte-teinte: var(--bs-danger-bg-subtle);
      --carte-icone: var(--bandeau-critique);
    }
    .carte-a-traiter {
      --carte-accent: var(--bandeau-a-traiter-accent);
      --carte-teinte: var(--bs-warning-bg-subtle);
      --carte-icone: var(--bandeau-a-traiter);
    }
    a.carte:hover {
      background: var(--carte-teinte);
      border-color: var(--carte-accent);
    }
    a.carte:focus-visible {
      outline: 2px solid var(--bs-focus-ring-color, var(--bs-primary));
      /* À l'intérieur : sans marge, un contour extérieur serait rogné par le bandeau */
      outline-offset: -2px;
    }

    .carte-icone {
      flex: none;
      font-size: 1rem;
      color: var(--carte-icone);
    }
    /* Le chiffre puis le libellé, sur une seule ligne de texte */
    .carte-texte {
      display: flex;
      align-items: baseline;
      gap: 0.375rem;
      min-width: 0;
      line-height: 1.15;
    }
    .carte-nombre {
      font-size: 1.125rem;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    .carte-mots {
      display: flex;
      align-items: baseline;
      gap: 0.5rem;
      min-width: 0;
    }
    .carte-libelle,
    .carte-detail {
      overflow: hidden;
      font-size: 0.75rem;
      color: var(--bs-secondary-color);
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .carte-detail {
      display: none;
    }

    /* Carte large (peu d'alertes) : le libellé en évidence, suivi du détail. */
    @container (min-width: 21rem) {
      .carte-libelle {
        font-weight: 600;
        color: var(--bs-body-color);
      }
      .carte-detail {
        display: block;
      }
    }
    .carte-chevron {
      position: absolute;
      right: 0.5rem;
      font-size: 0.875rem;
      color: var(--bs-secondary-color);
      opacity: 0;
      transition: opacity 0.15s ease;
    }
    a.carte:hover .carte-chevron,
    a.carte:focus-visible .carte-chevron {
      opacity: 1;
    }

    .bandeau-vide {
      display: flex;
      flex: 1;
      align-items: center;
      gap: 0.5rem;
      margin: 0;
      padding: 0 0.75rem;
      border: 1px solid var(--bs-success-border-subtle);
      border-left: 3px solid var(--bs-success);
      border-radius: var(--bs-border-radius);
      background: var(--bs-success-bg-subtle);
      color: var(--bs-success-text-emphasis);
    }
    .bandeau-vide-neutre {
      border-color: var(--bs-border-color);
      background: none;
      color: var(--bs-secondary-color);
    }

    /* Un bouton encadré, au fond des cartes : un simple lien se perdait sur le fond de la page. */
    .tout-voir {
      display: flex;
      flex: none;
      margin-left: auto;
      align-items: center;
      gap: 0.375rem;
      padding: 0 0.875rem;
      border: 1px solid var(--bs-border-color);
      border-radius: var(--bs-border-radius);
      background: var(--bs-body-bg);
      color: var(--bs-link-color);
      font-size: 0.875rem;
      font-weight: 600;
      white-space: nowrap;
      transition:
        background-color 0.15s ease,
        border-color 0.15s ease;
    }
    .tout-voir:hover {
      border-color: var(--bs-link-color);
      background: var(--bs-primary-bg-subtle);
    }
    .tout-voir:focus-visible {
      outline: 2px solid var(--bs-focus-ring-color, var(--bs-primary));
      /* À l'intérieur : sans marge, un contour extérieur serait rogné par le bandeau */
      outline-offset: -2px;
    }
    .tout-voir-nombre {
      font-weight: 700;
      color: var(--bs-body-color);
    }

    @media (prefers-reduced-motion: reduce) {
      .carte,
      .carte-chevron {
        transition: none;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BandeauAlertesWidgetComponent implements WidgetComponent {
  readonly item = input.required<DashboardItem>();
  /** Dans l'éditeur, les cartes ne naviguent pas : un clic sert à déplacer la tuile. */
  readonly editMode = input(false);
  readonly paramsChange = output<Record<string, string>>();

  protected readonly alertes = inject(AlertesOfficineService);
  protected readonly critiques = computed(() => this.alertes.alertesATraiter().filter(alerte => alerte.gravite === 'CRITIQUE'));
  protected readonly aTraiter = computed(() => this.alertes.alertesATraiter().filter(alerte => alerte.gravite === 'A_TRAITER'));

  /** Largeur maximale d'un groupe : ses cartes à leur largeur maximale, l'écart entre elles et le titre vertical. */
  protected largeurMax(cartes: number): string {
    return `calc(${cartes} * 30rem + ${cartes} * 0.5rem + 1.75rem)`;
  }

  /** Le libellé est tronqué sur un écran étroit : l'infobulle le redonne en entier, avec son détail et son contexte. */
  protected infobulle(alerte: AlerteOfficine): string {
    return [`${alerte.nombre} · ${alerte.libelle}`, alerte.detail, alerte.contexte].filter(Boolean).join('\n');
  }
}
