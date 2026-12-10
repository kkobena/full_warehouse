/** Un endpoint et le temps qu'il prend, tel que Micrometer le mesure. */
export interface EndpointMetrique {
  uri: string;
  methode: string;
  appels: number;
  moyenneMs: number;
  maxMs: number;
}

/** Une réponse en échec, groupée par endpoint, code HTTP et exception. */
export interface ErreurMetrique {
  uri: string;
  methode: string;
  statut: string;
  exception: string;
  nombre: number;
}

/** Un traitement Spring Batch — travail ou étape — et sa durée. */
export interface TraitementMetrique {
  nom: string;
  etape: string | null;
  executions: number;
  moyenneMs: number;
  maxMs: number;
}

/**
 * État du registre depuis le démarrage.
 *
 * Les mesures nullables peuvent manquer : le pool de connexions ne paraît qu'une fois sollicité,
 * et le ramasse-miettes G1 ne déclare pas toujours de plafond. `null` dit « pas mesuré », jamais
 * « zéro » — l'écran affiche alors un tiret.
 */
export interface MetriquesInstant {
  horodatage: string;
  demarreDepuisMinutes: number;
  requetes: number;
  erreursClient: number;
  erreursServeur: number;
  dureeMoyenneMs: number;
  heapUtiliseMo: number | null;
  heapPlafondMo: number | null;
  heapTauxPct: number | null;
  heapApresGcPct: number | null;
  gcPauseMs: number;
  connexionsActives: number | null;
  connexionsEnAttente: number | null;
  connexionsPlafond: number | null;
  threadsPlateforme: number | null;
  endpointsLents: EndpointMetrique[];
  erreurs: ErreurMetrique[];
  traitements: TraitementMetrique[];
}

/** Une ligne du relevé horaire, relue dans `metriques.jsonl`. */
export interface ReleveHistorique {
  horodatage: string;
  requetes: number;
  erreursClient: number;
  erreursServeur: number;
  dureeMoyenneMs: number;
  endpointPlusLent: string | null;
  dureePlusLentMs: number | null;
  gcPauseMs: number;
  heapMaxMo: number | null;
  heapPlafondMo: number | null;
  heapTauxMaxPct: number | null;
  heapApresGcPctMax: number | null;
  connexionsMax: number | null;
  attenteMax: number | null;
  threadsPlateformeMax: number | null;
}
