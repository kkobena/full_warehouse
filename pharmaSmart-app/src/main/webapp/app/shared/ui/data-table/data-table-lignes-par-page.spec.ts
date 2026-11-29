import { ApplicationRef, Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { DataTableComponent, PREFIXE_CLE_LIGNES_PAR_PAGE, ROWS_PER_PAGE_OPTIONS_DEFAUT } from './data-table.component';
import { AppTableLazyLoadEvent } from './table.types';

const LIGNES = Array.from({ length: 60 }, (_, i) => ({ id: i + 1 }));

/**
 * Une page telle que l'écrit un écran : deux tableaux, sans `[rowsPerPageOptions]` — la table
 * propose les siennes.
 */
@Component({
  imports: [DataTableComponent],
  template: `
    <app-data-table
      class="premier"
      [value]="lignes()"
      [paginator]="true"
      [rows]="rows"
      [lazy]="lazy"
      [totalRecords]="lazy ? 60 : undefined"
      [showRowsPerPageOptions]="avecSelecteur"
      [rowsStorageKey]="cle"
      (onLazyLoad)="chargements.push($event)"
    >
      <ng-template #body let-ligne>
        <tr>
          <td class="ligne">{{ ligne.id }}</td>
        </tr>
      </ng-template>
    </app-data-table>
    <app-data-table class="second" [value]="lignes()" [paginator]="true" [rows]="rows">
      <ng-template #body let-ligne>
        <tr>
          <td class="ligne">{{ ligne.id }}</td>
        </tr>
      </ng-template>
    </app-data-table>
  `,
})
class PageComponent {
  readonly lignes = signal(LIGNES);
  rows = 15;
  lazy = false;
  avecSelecteur = true;
  cle = '';
  chargements: AppTableLazyLoadEvent[] = [];
}

describe('DataTableComponent — lignes par page', () => {
  let fixture: ComponentFixture<PageComponent>;
  let page: PageComponent;

  const ouvrir = (reglages: Partial<PageComponent> = {}): void => {
    fixture = TestBed.createComponent(PageComponent);
    page = fixture.componentInstance;
    Object.assign(page, reglages);
    // Un cycle complet de l'application : le rendu, puis les crochets d'après-rendu, qui posent la
    // clé et reprennent la taille mémorisée ; le second affiche cette taille.
    fixture.autoDetectChanges();
    TestBed.inject(ApplicationRef).tick();
    TestBed.inject(ApplicationRef).tick();
  };
  const fermer = (): void => fixture.destroy();
  const selecteur = (tableau: string) => fixture.debugElement.query(By.css(`app-data-table.${tableau} app-select.app-table__page-size`));
  const lignesAffichees = (tableau: string): number => fixture.nativeElement.querySelectorAll(`app-data-table.${tableau} td.ligne`).length;
  const choisir = (tableau: string, taille: number): void => {
    selecteur(tableau).triggerEventHandler('selectionChange', taille);
    fixture.detectChanges();
  };
  const clesMemorisees = (): string[] => Object.keys(localStorage).filter(cle => cle.startsWith(PREFIXE_CLE_LIGNES_PAR_PAGE));

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({ imports: [PageComponent] }).compileComponents();
  });

  afterEach(() => localStorage.clear());

  it("propose les tailles par défaut quand l'écran n'en donne pas", () => {
    ouvrir();
    expect(selecteur('premier').componentInstance.items()).toEqual([...ROWS_PER_PAGE_OPTIONS_DEFAUT]);
  });

  it('masque le sélecteur à la demande', () => {
    ouvrir({ avecSelecteur: false });
    expect(selecteur('premier')).toBeNull();
  });

  it("mémorise le choix de l'utilisateur, une entrée par tableau", () => {
    ouvrir();
    choisir('premier', 30);
    choisir('second', 50);
    expect(clesMemorisees()).toHaveLength(2);
    expect(Object.values(localStorage).sort()).toEqual(['30', '50']);
  });

  it('reprend la taille de chaque tableau à la prochaine ouverture, sans toucher aux autres', () => {
    ouvrir();
    choisir('premier', 30);
    fermer();

    ouvrir();
    expect(lignesAffichees('premier')).toBe(30);
    expect(lignesAffichees('second')).toBe(15);
  });

  it('distingue deux tableaux du même composant par leur clé explicite', () => {
    ouvrir({ cle: 'journal-PROMOTIONS' });
    choisir('premier', 30);
    fermer();

    ouvrir({ cle: 'journal-REMISES' });
    expect(lignesAffichees('premier')).toBe(15);
    fermer();

    ouvrir({ cle: 'journal-PROMOTIONS' });
    expect(lignesAffichees('premier')).toBe(30);
  });

  it("ignore une taille mémorisée que l'écran ne propose plus", () => {
    ouvrir();
    choisir('premier', 30);
    const [cle] = clesMemorisees();
    localStorage.setItem(cle, '42');
    fermer();

    ouvrir();
    expect(lignesAffichees('premier')).toBe(15);
  });

  it("ne reprend rien quand l'écran masque le sélecteur", () => {
    ouvrir();
    choisir('premier', 30);
    fermer();

    ouvrir({ avecSelecteur: false });
    expect(lignesAffichees('premier')).toBe(15);
  });

  it('en lazy, demande au parent la page à la taille reprise', () => {
    ouvrir({ lazy: true });
    choisir('premier', 50);
    fermer();

    ouvrir({ lazy: true });
    expect(page.chargements).toEqual([expect.objectContaining({ first: 0, rows: 50 })]);
  });
});
