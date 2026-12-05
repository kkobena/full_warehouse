import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const CONTENEUR = process.env.E2E_DB_CONTAINER ?? 'pharma_smart_postgres';
const BASE = process.env.E2E_DB_NAME ?? 'pharma_smart';
const SCHEMA = process.env.PHARMA_DB_SCHEMA ?? 'pharma_smart';
// Base hors conteneur (PostgreSQL installé sur le poste) : URL libpq complète, par exemple
// postgresql://pharma_smart:motdepasse@localhost:5432/pharma_smart. Prend le pas sur le conteneur.
const URL_BASE = process.env.E2E_DB_URL;

function psql(args: string[], entree?: string): string {
  const [commande, prefixe] = URL_BASE
    ? ['psql', ['-d', URL_BASE]]
    : ['docker', ['exec', '-i', CONTENEUR, 'psql', '-U', 'postgres', '-d', BASE]];
  return execFileSync(commande, [...prefixe, '-v', 'ON_ERROR_STOP=1', ...args], {
    input: entree,
    encoding: 'utf8',
    // UTF8 : sous Windows, psql prendrait l'encodage de la console (WIN1252) et rejetterait les accents.
    env: { ...process.env, MSYS_NO_PATHCONV: '1', PGCLIENTENCODING: 'UTF8' },
  }).trim();
}

/** Valeur unique d'une requête de lecture, pour les vérifications de fin de parcours. */
export function lire(requete: string): string {
  return (
    // Par l'entrée standard, pas par -c : sous Windows, un argument de ligne de commande passe
    // dans la page de code ANSI et ses accents n'arrivent pas en UTF-8.
    psql(['-q', '-At'], `SET search_path = ${SCHEMA}, public; ${requete}`).split('\n').pop() ?? ''
  );
}

/** Rejoue un script du dépôt (chemin depuis la racine) dans la base de l'application. */
export function rejouer(script: string): void {
  psql([], readFileSync(join(__dirname, '..', '..', script), 'utf8'));
}

/**
 * Rejoue un script du jeu de démonstration (`scripts/demo-data/<nom>`). Ces scripts commencent par
 * `\i _header.sql`, chemin relatif au répertoire de lancement de psql — ici le conteneur, qui ne l'a pas :
 * l'en-tête est donc inséré à sa place, et le schéma posé comme `run_all.sql` le ferait.
 */
export function rejouerJeuDemo(nom: string): void {
  const dossier = join(__dirname, '..', '..', 'scripts', 'demo-data');
  const entete = readFileSync(join(dossier, '_header.sql'), 'utf8');
  const script = readFileSync(join(dossier, nom), 'utf8').replace(/^\\i _header\.sql[ \t\r]*$/m, () => entete);
  psql([], `\\set schema ${SCHEMA}\n${script}`);
}

/** Joue une instruction d'écriture (jeu d'essai de fin de préparation). */
export function executer(instruction: string): void {
  psql([], `SET search_path = ${SCHEMA}, public; ${instruction}`);
}
