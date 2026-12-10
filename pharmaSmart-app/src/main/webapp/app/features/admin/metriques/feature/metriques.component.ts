import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';

import { ChartComponent } from 'app/shared/chart/chart.component';
import { ChartThemeColorsService } from 'app/shared/chart/chart-theme-colors.service';
import {
  AppKpiAccent,
  AppPillOption,
  ButtonComponent,
  CardComponent,
  DataTableComponent,
  KpiItemComponent,
  KpiStripComponent,
  PillSelectorComponent,
  ToolbarComponent,
} from 'app/shared/ui';
import { formatNumber as formatNombre, formatPercent as formatPourcentage } from 'app/shared/utils/format-utils';
import { MetriquesApiService } from '../data-access/metriques-api.service';

/** Au-delà, un tas qui reste plein après ramassage annonce une JVM à l'étroit. */
const SEUIL_MEMOIRE_PCT = 80;

/**
 * Une tuile du bandeau : valeur déjà mise en forme, tiret si la mesure manque.
 *
 * `taux` n'est renseigné que pour ce qui s'exprime en part d'un tout — la tuile affiche alors une
 * jauge sous sa valeur. Un compteur (requêtes servies, pauses) n'a pas de taux : il n'a pas de
 * plafond auquel se rapporter.
 */
export interface TuileMetrique {
  libelle: string;
  valeur: string;
  icone: string;
  accent: AppKpiAccent;
  info: string;
  taux: number | null;
  barre: string;
}

/** « 435 / 11 744 Mo », ou un tiret si la mesure manque ; sans plafond, la valeur seule. */
function formaterMesure(valeur: number | null, plafond: number | null, unite: string): string {
  if (valeur == null) {
    return '—';
  }
  const suffixe = unite ? ` ${unite}` : '';
  return plafond == null ? `${formatNombre(valeur)}${suffixe}` : `${formatNombre(valeur)} / ${formatNombre(plafond)}${suffixe}`;
}

function estSousPression(apresGc: number | null | undefined): boolean {
  return apresGc != null && apresGc >= SEUIL_MEMOIRE_PCT;
}

/** Vert jusqu'au premier seuil, ambre ensuite, rouge au-delà : la couleur dit quoi regarder. */
function couleurJauge(taux: number | null, alerte: number, critique: number): string {
  if (taux == null || taux < alerte) {
    return 'bg-success';
  }
  return taux < critique ? 'bg-warning' : 'bg-danger';
}

/** Part d'un plafond, quand les deux sont mesurés. */
function calculerPart(valeur: number | null, plafond: number | null): number | null {
  if (valeur == null || plafond == null || plafond <= 0) {
    return null;
  }
  return (100 * valeur) / plafond;
}

/**
 * Métriques et santé du poste.
 *
 * <p>Deux horizons, et c'est tout l'écran. L'état vient du registre Micrometer, qui vit en mémoire
 * et repart de zéro à chaque démarrage : il dit comment va le poste depuis ce matin. La tendance
 * vient du relevé horaire écrit à côté des journaux, seul à survivre à l'extinction du poste : il
 * dit comment il allait le mois dernier.
 *
 * <p>Une mesure absente s'affiche en tiret, jamais en zéro : le pool de connexions ne paraît
 * qu'une fois sollicité, et un tiret dit « pas mesuré ».
 */
@Component({
  selector: 'app-metriques',
  templateUrl: './metriques.component.html',
  styleUrl: './metriques.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ButtonComponent,
    CardComponent,
    ChartComponent,
    DataTableComponent,
    FormsModule,
    KpiItemComponent,
    KpiStripComponent,
    PillSelectorComponent,
    ToolbarComponent,
  ],
})
export class MetriquesComponent {
  private readonly api = inject(MetriquesApiService);
  private readonly couleurs = inject(ChartThemeColorsService).colors;

  protected readonly jours = signal(30);

  protected readonly fenetres: readonly AppPillOption[] = [
    { label: '7 jours', value: 7 },
    { label: '30 jours', value: 30 },
    { label: '90 jours', value: 90 },
    { label: '12 mois', value: 365 },
  ];

  protected readonly instant = rxResource({ stream: () => this.api.lireInstant() });

  protected readonly historique = rxResource({
    params: () => this.jours(),
    stream: ({ params }) => this.api.lireHistorique(params),
  });

  /**
   * Les tuiles sont construites ici, valeurs déjà mises en forme : l'écran ne compose pas de
   * phrase, et une mesure absente devient un tiret plutôt qu'un zéro trompeur.
   */
  protected readonly tuiles = computed<TuileMetrique[]>(() => {
    const mesures = this.instant.value();
    if (!mesures) {
      return [];
    }
    const erreurs = mesures.erreursClient + mesures.erreursServeur;
    const tauxErreur = mesures.requetes > 0 ? (100 * erreurs) / mesures.requetes : null;
    return [
      {
        libelle: 'Requêtes servies',
        valeur: formatNombre(mesures.requetes),
        icone: 'fa-solid fa-right-left',
        accent: 'none',
        info: `Depuis le démarrage, il y a ${this.lireDemarrage(mesures.demarreDepuisMinutes)}.`,
        taux: null,
        barre: '',
      },
      {
        libelle: 'Durée moyenne',
        valeur: `${formatNombre(mesures.dureeMoyenneMs)} ms`,
        icone: 'fa-solid fa-stopwatch',
        accent: 'none',
        info: 'Moyenne de toutes les requêtes HTTP depuis le démarrage.',
        taux: null,
        barre: '',
      },
      {
        libelle: "Taux d'erreur",
        valeur: tauxErreur == null ? '—' : `${formatPourcentage(tauxErreur)} %`,
        icone: 'fa-solid fa-triangle-exclamation',
        accent: mesures.erreursServeur > 0 ? 'danger' : 'none',
        info: `${formatNombre(mesures.erreursClient)} côté client, ${formatNombre(mesures.erreursServeur)} côté serveur.`,
        taux: tauxErreur,
        barre: couleurJauge(tauxErreur, 1, 5),
      },
      {
        libelle: 'Mémoire du tas',
        valeur: formaterMesure(mesures.heapUtiliseMo, mesures.heapPlafondMo, 'Mo'),
        icone: 'fa-solid fa-microchip',
        accent: estSousPression(mesures.heapApresGcPct) ? 'danger' : 'none',
        info:
          mesures.heapTauxPct == null
            ? 'Plafond non déclaré par le ramasse-miettes.'
            : `${formatPourcentage(mesures.heapTauxPct)} % du plafond configuré.`,
        taux: mesures.heapTauxPct,
        barre: couleurJauge(mesures.heapTauxPct, 70, 90),
      },
      {
        libelle: 'Tas après ramassage',
        valeur: mesures.heapApresGcPct == null ? '—' : `${formatPourcentage(mesures.heapApresGcPct)} %`,
        icone: 'fa-solid fa-broom',
        accent: estSousPression(mesures.heapApresGcPct) ? 'danger' : 'none',
        info: "Ce qui subsiste une fois les déchets ramassés : c'est cette part qui signale une vraie pression.",
        taux: mesures.heapApresGcPct,
        barre: couleurJauge(mesures.heapApresGcPct, 60, SEUIL_MEMOIRE_PCT),
      },
      {
        libelle: 'Pauses du ramasse-miettes',
        valeur: `${formatNombre(mesures.gcPauseMs)} ms`,
        icone: 'fa-solid fa-hourglass-half',
        accent: 'none',
        info: 'Temps cumulé pendant lequel la JVM était arrêtée.',
        taux: null,
        barre: '',
      },
      {
        libelle: 'Connexions à la base',
        valeur: formaterMesure(mesures.connexionsActives, mesures.connexionsPlafond, ''),
        icone: 'fa-solid fa-database',
        accent: (mesures.connexionsEnAttente ?? 0) > 0 ? 'warning' : 'none',
        info:
          mesures.connexionsEnAttente == null
            ? "Le pool n'a pas encore servi."
            : `${formatNombre(mesures.connexionsEnAttente)} requête(s) en attente d'une connexion.`,
        taux: calculerPart(mesures.connexionsActives, mesures.connexionsPlafond),
        barre: couleurJauge(calculerPart(mesures.connexionsActives, mesures.connexionsPlafond), 70, 90),
      },
      {
        libelle: 'Threads de plate-forme',
        valeur: mesures.threadsPlateforme == null ? '—' : formatNombre(mesures.threadsPlateforme),
        icone: 'fa-solid fa-layer-group',
        accent: 'none',
        info: 'Indicatif : les requêtes tournent en threads virtuels, qui ne figurent pas ici.',
        taux: null,
        barre: '',
      },
    ];
  });

  protected readonly courbe = computed(() => {
    const releves = this.historique.value();
    if (!releves?.length) {
      return null;
    }
    const couleurs = this.couleurs();
    const etiquettes: string[] = [];
    const requetes: number[] = [];
    const memoire: (number | null)[] = [];
    for (const releve of releves) {
      etiquettes.push(releve.horodatage.replace('T', ' '));
      requetes.push(releve.requetes);
      memoire.push(releve.heapApresGcPctMax ?? releve.heapTauxMaxPct);
    }
    return {
      labels: etiquettes,
      datasets: [
        {
          label: 'Requêtes',
          data: requetes,
          borderColor: couleurs.series[0],
          backgroundColor: couleurs.series[0],
          yAxisID: 'y',
          tension: 0.3,
        },
        {
          label: 'Tas après ramassage (%)',
          data: memoire,
          borderColor: couleurs.series[1],
          backgroundColor: couleurs.series[1],
          yAxisID: 'y1',
          tension: 0.3,
        },
      ],
    };
  });

  /**
   * Les pics, que la moyenne cache. La durée du plus lent endpoint de l'heure dit ce qu'un
   * utilisateur a réellement attendu au pire moment ; les connexions en attente disent si la base
   * a fait la queue.
   */
  protected readonly pics = computed(() => {
    const releves = this.historique.value();
    if (!releves?.length) {
      return null;
    }
    const couleurs = this.couleurs();
    const etiquettes: string[] = [];
    const attentes: (number | null)[] = [];
    const connexions: (number | null)[] = [];
    const lenteurs: (number | null)[] = [];
    for (const releve of releves) {
      etiquettes.push(releve.horodatage.replace('T', ' '));
      lenteurs.push(releve.dureePlusLentMs);
      connexions.push(releve.connexionsMax);
      attentes.push(releve.attenteMax);
    }
    return {
      labels: etiquettes,
      datasets: [
        {
          type: 'bar',
          label: 'Endpoint le plus lent (ms)',
          data: lenteurs,
          backgroundColor: couleurs.series[2],
          borderColor: couleurs.series[2],
          yAxisID: 'y',
        },
        {
          type: 'line',
          label: 'Connexions utilisées',
          data: connexions,
          borderColor: couleurs.series[3],
          backgroundColor: couleurs.series[3],
          yAxisID: 'y1',
          tension: 0.3,
        },
        {
          type: 'line',
          label: "Requêtes en attente d'une connexion",
          data: attentes,
          borderColor: couleurs.series[4],
          backgroundColor: couleurs.series[4],
          yAxisID: 'y1',
          tension: 0.3,
        },
      ],
    };
  });

  protected readonly optionsPics = computed(() => {
    const couleurs = this.couleurs();
    return {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: { legend: { labels: { color: couleurs.text } } },
      scales: {
        x: { ticks: { color: couleurs.textMuted, maxTicksLimit: 12 }, grid: { color: couleurs.border } },
        y: {
          beginAtZero: true,
          ticks: { color: couleurs.textMuted },
          grid: { color: couleurs.border },
          title: { display: true, text: 'Millisecondes', color: couleurs.textMuted },
        },
        y1: {
          beginAtZero: true,
          position: 'right',
          ticks: { color: couleurs.textMuted, precision: 0 },
          grid: { drawOnChartArea: false },
          title: { display: true, text: 'Connexions', color: couleurs.textMuted },
        },
      },
    };
  });

  protected readonly optionsCourbe = computed(() => {
    const couleurs = this.couleurs();
    return {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: { legend: { labels: { color: couleurs.text } } },
      scales: {
        x: { ticks: { color: couleurs.textMuted, maxTicksLimit: 12 }, grid: { color: couleurs.border } },
        y: {
          beginAtZero: true,
          ticks: { color: couleurs.textMuted },
          grid: { color: couleurs.border },
          title: { display: true, text: 'Requêtes', color: couleurs.textMuted },
        },
        y1: {
          beginAtZero: true,
          max: 100,
          position: 'right',
          ticks: { color: couleurs.textMuted },
          grid: { drawOnChartArea: false },
          title: { display: true, text: '% du tas', color: couleurs.textMuted },
        },
      },
    };
  });

  protected rafraichir(): void {
    this.instant.reload();
    this.historique.reload();
  }

  protected changerFenetre(jours: number): void {
    this.jours.set(jours);
  }

  /** Durée de fonctionnement, en jours et heures : « 3 j 04 h » se lit mieux que 4 564 minutes. */
  protected lireDemarrage(minutes: number): string {
    const jours = Math.floor(minutes / 1440);
    const heures = Math.floor((minutes % 1440) / 60);
    if (jours > 0) {
      return `${jours} j ${heures} h`;
    }
    return heures > 0 ? `${heures} h ${minutes % 60} min` : `${minutes} min`;
  }
}
