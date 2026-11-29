import { ComponentFixture, TestBed } from '@angular/core/testing';
import { JournalRemisesFiltresStore } from '../../data-access/journal-remises-filtres.store';
import { NatureJournal } from '../../models/journal-remises.model';
import { JournalFiltresComponent } from './journal-filtres.component';

describe('Journal des remises — barre de filtres', () => {
  let fixture: ComponentFixture<JournalFiltresComponent>;
  let store: JournalRemisesFiltresStore;

  function creer(nature: NatureJournal | null): HTMLElement {
    fixture = TestBed.createComponent(JournalFiltresComponent);
    fixture.componentRef.setInput('idPrefixe', 'essai');
    fixture.componentRef.setInput('nature', nature);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function origines(element: HTMLElement): string[] {
    const groupe = element.querySelector('[aria-label="Origine de la remise"]');
    return Array.from(groupe?.querySelectorAll('button') ?? []).map(b => b.textContent?.trim() ?? '');
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [JournalFiltresComponent], providers: [JournalRemisesFiltresStore] });
    store = TestBed.inject(JournalRemisesFiltresStore);
  });

  it("ne propose sur les promotions que les origines qu'une promotion peut avoir", () => {
    expect(origines(creer('PROMOTIONS'))).toEqual(['Toutes origines', 'Promotion', 'Cumul']);
  });

  it("ne propose sur les remises produit que les origines qu'une grille peut avoir", () => {
    expect(origines(creer('REMISES'))).toEqual(['Toutes origines', 'Remise produit', 'Cumul']);
  });

  it("n'a pas d'origine pour les UG ni pour la synthèse", () => {
    expect(origines(creer('UG'))).toEqual([]);
    expect(origines(creer(null))).toEqual([]);
  });

  it("revient à toutes les origines quand celle de l'onglet précédent n'a pas de sens ici", () => {
    store.origine.set('PROMOTION');
    creer('REMISES');
    expect(store.origine()).toBeNull();
  });

  it("garde « Cumul » d'un onglet à l'autre", () => {
    store.origine.set('CUMUL');
    creer('REMISES');
    expect(store.origine()).toBe('CUMUL');
  });
});
