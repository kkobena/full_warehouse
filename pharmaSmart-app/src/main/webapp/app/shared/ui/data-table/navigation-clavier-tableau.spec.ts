import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { DataTableComponent } from './data-table.component';
import { ChampRechercheTableauDirective, LigneNavigableDirective } from './navigation-clavier-tableau';

interface Ligne {
  id: number;
}

@Component({
  imports: [DataTableComponent, ChampRechercheTableauDirective, LigneNavigableDirective],
  template: `
    <app-data-table [value]="lignes()" [scrollable]="false">
      <ng-template #caption><input appChampRechercheTableau /></ng-template>
      <ng-template #body let-ligne>
        <tr [appLigneNavigable]="ligne" (activer)="activees.push($event)">
          <td>{{ ligne.id }}</td>
          <td><input class="dans-la-ligne" /></td>
        </tr>
      </ng-template>
    </app-data-table>
  `,
})
class HoteComponent {
  readonly lignes = signal<Ligne[]>([{ id: 1 }, { id: 2 }, { id: 3 }]);
  activees: Ligne[] = [];
}

describe('Navigation clavier dans un tableau', () => {
  let fixture: ComponentFixture<HoteComponent>;
  let element: HTMLElement;

  const champ = (): HTMLInputElement => element.querySelector('input[appChampRechercheTableau]')!;
  const lignes = (): HTMLElement[] => Array.from(element.querySelectorAll<HTMLElement>('tr.app-table__row--navigable'));
  const presser = (cible: HTMLElement, key: string, shiftKey = false): KeyboardEvent => {
    const event = new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true });
    cible.dispatchEvent(event);
    return event;
  };

  beforeEach(() => {
    fixture = TestBed.createComponent(HoteComponent);
    fixture.detectChanges();
    element = fixture.nativeElement as HTMLElement;
    document.body.appendChild(element);
  });

  afterEach(() => element.remove());

  it('rappelle les touches sous le caption, une fois le champ posé', () => {
    expect(element.querySelector('.app-table__aide-clavier')?.textContent).toContain('choisir');
  });

  it('rend chaque ligne focusable', () => {
    expect(lignes().map(l => l.tabIndex)).toEqual([0, 0, 0]);
  });

  it('Tab et ↓ depuis le champ vont à la première ligne ; Maj+Tab reste au navigateur', () => {
    expect(presser(champ(), 'Tab').defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(lignes()[0]);
    champ().focus();
    presser(champ(), 'ArrowDown');
    expect(document.activeElement).toBe(lignes()[0]);
    expect(presser(champ(), 'Tab', true).defaultPrevented).toBe(false);
  });

  it('laisse Tab au navigateur quand le tableau est vide', () => {
    fixture.componentInstance.lignes.set([]);
    fixture.detectChanges();
    expect(presser(champ(), 'Tab').defaultPrevented).toBe(false);
  });

  it('↑ ↓ Début Fin parcourent les lignes, ↑ sur la première remonte au champ', () => {
    presser(lignes()[0], 'ArrowDown');
    expect(document.activeElement).toBe(lignes()[1]);
    presser(lignes()[1], 'End');
    expect(document.activeElement).toBe(lignes()[2]);
    presser(lignes()[2], 'ArrowDown');
    expect(document.activeElement).toBe(lignes()[2]);
    presser(lignes()[2], 'Home');
    expect(document.activeElement).toBe(lignes()[0]);
    presser(lignes()[0], 'ArrowUp');
    expect(document.activeElement).toBe(champ());
  });

  it('Entrée et Espace activent la ligne, sans remonter au conteneur', () => {
    let remontee = false;
    element.addEventListener('keydown', () => (remontee = true));
    presser(lignes()[1], 'Enter');
    presser(lignes()[2], ' ');
    expect(fixture.componentInstance.activees).toEqual([{ id: 2 }, { id: 3 }]);
    expect(remontee).toBe(false);
  });

  it("laisse les touches d'un champ de la ligne à ce champ", () => {
    const saisie = element.querySelector<HTMLInputElement>('.dans-la-ligne')!;
    expect(presser(saisie, 'Enter').defaultPrevented).toBe(false);
    expect(presser(saisie, 'ArrowDown').defaultPrevented).toBe(false);
    expect(fixture.componentInstance.activees).toEqual([]);
  });
});
