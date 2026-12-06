import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import { gabaritDe, verifierGabarit } from './verification-boutons';

/** Gabarit minimal : une barre d'outils dont la zone d'actions contient `actions`. */
const barre = (actions: string): string => `
  <app-toolbar title="Écran">
    <ng-container ngProjectAs="[toolbarActions]">
      ${actions}
    </ng-container>
  </app-toolbar>`;

const regles = (html: string): string[] => verifierGabarit('essai.html', html).map(e => e.regle);

describe('verifierGabarit', () => {
  it('accepte une barre conforme : Rechercher plein, export en contour, principal au bord droit', () => {
    expect(
      regles(
        barre(`
          <app-button icon="fa-solid fa-magnifying-glass" label="Rechercher" severity="info" />
          <app-export-button (exporter)="exporter($event)" [formats]="['PDF', 'Excel']" />
          <app-button icon="fa-solid fa-plus" label="Nouveau client" />`),
      ),
    ).toEqual([]);
  });

  it('refuse deux principaux pleins visibles ensemble', () => {
    expect(
      regles(
        barre(`<app-button label="Nouveau" icon="fa-solid fa-plus" /><app-button label="Enregistrer" icon="fa-solid fa-floppy-disk" />`),
      ),
    ).toContain('principal-unique');
  });

  it('ne compte pas ensemble deux boutons de branches opposées', () => {
    const html = barre(`
      @if (lecture) {
        <app-button icon="fa-solid fa-pencil" label="Modifier" />
      } @else {
        <app-button icon="fa-solid fa-floppy-disk" label="Enregistrer" />
      }`);
    expect(regles(html)).toEqual([]);
  });

  it('traite les @case d’un @switch comme des branches', () => {
    const html = barre(`
      @switch (mode) {
        @case ('a') { <app-button icon="fa-solid fa-plus" label="Nouveau" /> }
        @case ('b') { <app-button icon="fa-solid fa-floppy-disk" label="Enregistrer" /> }
      }`);
    expect(regles(html)).toEqual([]);
  });

  it('exige que le principal soit le dernier bouton', () => {
    expect(
      regles(
        barre(
          `<app-button icon="fa-solid fa-plus" label="Nouveau" /><app-button [text]="true" icon="fa-solid fa-arrow-left" label="Retour" severity="secondary" />`,
        ),
      ),
    ).toContain('position');
  });

  it('signale un synonyme, une sévérité d’état et une icône contraire au geste', () => {
    const html = barre(`
      <app-button [outlined]="true" icon="fa-solid fa-file-pdf" label="Exporter PDF" severity="secondary" />
      <app-button [outlined]="true" label="Top 50" severity="info" />
      <app-button icon="fa-solid fa-check" label="Nouveau" />`);
    expect(regles(html)).toEqual(expect.arrayContaining(['synonyme', 'severite', 'icone']));
  });

  it('refuse un bouton icône sans nom, et reconnaît l’action par son ariaLabel', () => {
    expect(regles(barre(`<app-button [text]="true" icon="fa-solid fa-arrows-rotate" severity="info" />`))).toContain('nom');
    expect(regles(barre(`<app-button [text]="true" ariaLabel="Actualiser" icon="fa-solid fa-arrows-rotate" severity="info" />`))).toEqual(
      [],
    );
  });

  it('impose le rang du registre : Retour en texte, export en contour', () => {
    expect(regles(barre(`<app-button icon="fa-solid fa-arrow-left" label="Retour" severity="secondary" />`))).toContain('rang');
    expect(regles(barre(`<app-button icon="fa-solid fa-print" label="Imprimer" severity="secondary" />`))).toContain('rang');
  });

  it('regroupe les exports et plafonne la zone d’actions à quatre contrôles', () => {
    const exports = barre(`
      <app-button [outlined]="true" icon="fa-solid fa-file-pdf" label="PDF" severity="secondary" />
      <app-button [outlined]="true" icon="fa-solid fa-file-excel" label="Excel" severity="secondary" />`);
    expect(regles(exports)).toContain('export-unique');

    const cinq = barre(
      Array.from({ length: 5 }, (_, i) => `<app-button [outlined]="true" label="Action ${i}" severity="secondary" />`).join(''),
    );
    expect(regles(cinq)).toContain('plafond');
  });

  it('ignore la variante mobile, sauf pour le nom', () => {
    const html = barre(`
      <div class="pharma-hide-mobile"><app-button icon="fa-solid fa-plus" label="Nouveau" /></div>
      <div class="pharma-show-mobile"><app-button icon="fa-solid fa-plus" ariaLabel="Nouveau" /></div>`);
    expect(regles(html)).toEqual([]);
  });

  it('signale les barres faites à la main', () => {
    expect(regles(`<div class="pharma-toolbar"><div class="pharma-toolbar-header">Titre</div></div>`)).toContain('barre-outils-composant');
    expect(regles(`<div class="bulk-action-bar"><span class="bulk-count">2</span></div>`)).toContain('barre-lot-composant');
  });

  it('barre de lot : destructif en contour et en dernier, avant Désélectionner', () => {
    const conforme = `
      <app-bulk-action-bar [count]="2">
        <app-button [outlined]="true" icon="fa-solid fa-pause" label="Mettre en veille" severity="secondary" />
        <app-button [outlined]="true" icon="fa-solid fa-trash" label="Supprimer" severity="danger" />
        <app-button [text]="true" ariaLabel="Désélectionner tout" icon="fa-solid fa-xmark" severity="secondary" />
      </app-bulk-action-bar>`;
    expect(regles(conforme)).toEqual([]);

    const destructifPlein = `
      <app-bulk-action-bar [count]="2">
        <app-button icon="fa-solid fa-trash" label="Supprimer" severity="danger" />
        <app-button [outlined]="true" label="Fusionner" severity="secondary" />
      </app-bulk-action-bar>`;
    expect(regles(destructifPlein)).toEqual(expect.arrayContaining(['destructif', 'position']));
  });

  it('impose app-export-button pour tout export, et le compte comme l’export de la barre', () => {
    expect(regles(barre(`<app-button [outlined]="true" icon="fa-solid fa-file-pdf" label="PDF" severity="secondary" />`))).toContain(
      'export-composant',
    );
    // Hors barre aussi : une carte, un panneau.
    expect(regles(`<div class="carte"><app-button icon="fa-solid fa-download" label="Exporter (CSV)" size="small" /></div>`)).toContain(
      'export-composant',
    );
    expect(
      regles(barre(`<app-export-button (exporter)="pdf()" [formats]="['PDF']" /><app-button icon="fa-solid fa-plus" label="Nouveau" />`)),
    ).toEqual([]);
    expect(regles(barre(`<app-export-button [formats]="a" /><app-export-button [formats]="b" />`))).toContain('export-unique');
  });

  it('« Imprimer » n’est un export que dans une barre d’outils ; un pied de modale garde sa validation', () => {
    expect(regles(`<app-button icon="fa-solid fa-print" label="Imprimer" />`)).toEqual([]);
    expect(regles(barre(`<app-button [outlined]="true" icon="fa-solid fa-print" label="Imprimer" severity="secondary" />`))).toContain(
      'export-composant',
    );
    expect(regles(`<div class="modal-footer"><app-button icon="fa-solid fa-download" label="Exporter" /></div>`)).toEqual([]);
  });

  it('reconnaît un export icône seule à son infobulle, sauf dans une ligne de tableau', () => {
    expect(regles(`<div><app-button [text]="true" icon="fa-solid fa-file-pdf" ngbTooltip="Exporter en PDF" /></div>`)).toContain(
      'export-composant',
    );
    expect(
      regles(`<table><tr><td><app-button [text]="true" ariaLabel="Exporter PDF" icon="fa-solid fa-file-pdf" /></td></tr></table>`),
    ).toEqual([]);
    expect(regles(`<app-modal><ng-container ngProjectAs="[footer]"><app-button label="Exporter" /></ng-container></app-modal>`)).toEqual(
      [],
    );
  });

  it('lit le gabarit en ligne d’un composant, numéros de ligne compris', () => {
    const source = [
      "import { Component } from '@angular/core';",
      '@Component({',
      '  template: `',
      '    <app-button label="PDF" />`,',
      '})',
      'export class C {}',
    ].join('\n');
    const gabarit = gabaritDe('c.component.ts', source)!;
    expect(verifierGabarit('c.component.ts', gabarit).map(e => [e.regle, e.ligne])).toEqual([['export-composant', 4]]);
    expect(gabaritDe('c.component.spec.ts', source)).toBeNull();
  });

  it('ne se laisse pas tromper par les chevrons et accolades des attributs', () => {
    const html = barre(`
      <div [ngClass]="{ actif: n > 2 }">
        <app-export-button [disabled]="n > 3" [formats]="['PDF']" />
      </div>
      <app-button icon="fa-solid fa-plus" label="Nouveau" />`);
    expect(regles(html)).toEqual([]);
  });
});

/**
 * Le garde-fou lui-même : tous les gabarits de l'application respectent le plan des boutons
 * d'action (docs/PLAN-ORGANISATION-BOUTONS-ACTION.md). En cas d'échec, `npm run lint:boutons`
 * imprime le même rapport, fichier et ligne.
 */
describe('gabarits de l’application', () => {
  const racine = join(__dirname, '../..');
  const gabarits = (dossier: string): string[] =>
    readdirSync(dossier).flatMap(nom => {
      const chemin = join(dossier, nom);
      if (statSync(chemin).isDirectory()) {
        return gabarits(chemin);
      }
      return nom.endsWith('.html') || nom.endsWith('.ts') ? [chemin] : [];
    });

  it('n’ont aucun écart au plan des boutons d’action', () => {
    // Les .html, et les gabarits écrits en ligne dans les composants (`template: `…``).
    const ecarts = gabarits(racine).flatMap(chemin => {
      const gabarit = gabaritDe(chemin, readFileSync(chemin, 'utf-8'));
      return gabarit === null ? [] : verifierGabarit(relative(racine, chemin).replace(/\\/g, '/'), gabarit);
    });
    expect(ecarts.map(e => `${e.fichier}:${e.ligne} [${e.regle}] ${e.message}`)).toEqual([]);
  });
});
