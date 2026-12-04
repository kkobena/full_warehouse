import { Component, ErrorHandler, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PlanificateurFocus } from './planificateur-focus.service';

@Component({ template: '@if (visible()) {<input />}' })
class ChampConditionnel {
  readonly visible = signal(false);
}

/** Lot 10 : l'ordre des focus est celui des demandes, et rien ne part avant le rendu. */
describe('PlanificateurFocus', () => {
  let planificateur: PlanificateurFocus;
  const erreurs = { handleError: jest.fn() };

  /** Un cycle complet : le rendu, puis la tâche qui suit. */
  const cycle = (): void => {
    TestBed.tick();
    jest.runOnlyPendingTimers();
  };

  beforeEach(() => {
    jest.useFakeTimers();
    erreurs.handleError.mockClear();
    TestBed.configureTestingModule({ providers: [{ provide: ErrorHandler, useValue: erreurs }] });
    planificateur = TestBed.inject(PlanificateurFocus);
  });

  afterEach(() => jest.useRealTimers());

  it("ne s'exécute pas sur-le-champ, et trouve l'élément que le rendu vient de créer", () => {
    const fixture = TestBed.createComponent(ChampConditionnel);
    fixture.autoDetectChanges();
    let trouve: Element | null = null;

    fixture.componentInstance.visible.set(true);
    planificateur.planifier(() => (trouve = (fixture.nativeElement as HTMLElement).querySelector('input')));
    expect(trouve).toBeNull();

    cycle();

    expect(trouve).not.toBeNull();
  });

  it("passe après un setTimeout(0) lancé avant lui (restitution du focus d'une modale)", () => {
    const ordre: string[] = [];
    setTimeout(() => ordre.push('modale'), 0);
    planificateur.planifier(() => ordre.push('demande'));

    cycle();

    expect(ordre).toEqual(['modale', 'demande']);
  });

  it("exécute toutes les demandes d'un cycle, dans l'ordre", () => {
    const ordre: string[] = [];
    planificateur.planifier(() => ordre.push('quantité à 1'));
    planificateur.planifier(() => ordre.push('quantité tapée'));

    cycle();

    expect(ordre).toEqual(['quantité à 1', 'quantité tapée']);
  });

  it("renvoie au cycle suivant une demande faite pendant l'exécution", () => {
    const selection = jest.fn();
    planificateur.planifier(() => planificateur.planifier(selection));

    cycle();
    expect(selection).not.toHaveBeenCalled();

    cycle();
    expect(selection).toHaveBeenCalledTimes(1);
  });

  it("une demande en échec n'empêche pas les suivantes", () => {
    const suivante = jest.fn();
    planificateur.planifier(() => {
      throw new Error('composant détruit');
    });
    planificateur.planifier(suivante);

    cycle();

    expect(suivante).toHaveBeenCalled();
    expect(erreurs.handleError).toHaveBeenCalled();
  });
});
