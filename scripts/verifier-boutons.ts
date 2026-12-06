/**
 * Rapport des écarts au plan des boutons d'action (docs/PLAN-ORGANISATION-BOUTONS-ACTION.md, §6).
 *
 *   npm run lint:boutons              rapport, sortie 0
 *   npm run lint:boutons -- --strict  sortie 1 s'il reste un écart
 *
 * Le même contrôle tourne dans la suite Jest (`verification-boutons.spec.ts`), en bloquant.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import { Ecart, gabaritDe, verifierGabarit } from '../pharmaSmart-app/src/main/webapp/app/shared/ui/verification-boutons';

const racine = join(__dirname, '../pharmaSmart-app/src/main/webapp/app');

function gabarits(dossier: string): string[] {
  return readdirSync(dossier).flatMap(nom => {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) {
      return gabarits(chemin);
    }
    return nom.endsWith('.html') || nom.endsWith('.ts') ? [chemin] : [];
  });
}

// Les .html, et les gabarits écrits en ligne dans les composants (`template: `…``).
const ecarts: Ecart[] = gabarits(racine).flatMap(chemin => {
  const gabarit = gabaritDe(chemin, readFileSync(chemin, 'utf-8'));
  return gabarit === null ? [] : verifierGabarit(relative(racine, chemin).replace(/\\/g, '/'), gabarit);
});

const parRegle = new Map<string, number>();
for (const ecart of ecarts) {
  console.log(`${ecart.fichier}:${ecart.ligne}  [${ecart.regle}]  ${ecart.message}`);
  parRegle.set(ecart.regle, (parRegle.get(ecart.regle) ?? 0) + 1);
}
console.log(`\n${ecarts.length} écart(s) dans ${new Set(ecarts.map(e => e.fichier)).size} gabarit(s)`);
for (const [regle, nombre] of [...parRegle].sort((a, b) => b[1] - a[1])) {
  console.log(`  ${regle.padEnd(24)} ${nombre}`);
}

if (process.argv.includes('--strict') && ecarts.length > 0) {
  process.exit(1);
}
