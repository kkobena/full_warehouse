import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { suivreCompteurVentesEnAttente } from './compteur-ventes-en-attente';

const venteCourante = signal<number | null>(null);
const actif = signal(true);
const charger = jest.fn<undefined, []>();

@Component({ template: '' })
class HoteComponent {
  constructor() {
    suivreCompteurVentesEnAttente(
      () => venteCourante(),
      () => actif(),
      () => {
        charger();
      },
    );
  }
}

describe('suivreCompteurVentesEnAttente', () => {
  let visibilite: DocumentVisibilityState;

  const creer = (): ComponentFixture<HoteComponent> => {
    const fixture = TestBed.createComponent(HoteComponent);
    TestBed.tick();
    return fixture;
  };
  const changerVisibilite = (etat: DocumentVisibilityState): void => {
    visibilite = etat;
    document.dispatchEvent(new Event('visibilitychange'));
  };

  beforeEach(() => {
    venteCourante.set(null);
    actif.set(true);
    charger.mockReset();
    visibilite = 'visible';
    jest.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibilite);
  });

  afterEach(() => jest.restoreAllMocks());

  it('charge une fois à la création', () => {
    creer();
    expect(charger).toHaveBeenCalledTimes(1);
  });

  it('recharge quand la vente courante change, pas sans changement', () => {
    creer();
    venteCourante.set(12);
    TestBed.tick();
    venteCourante.set(12);
    TestBed.tick();
    venteCourante.set(null); // mise en attente, finalisation, abandon
    TestBed.tick();
    expect(charger).toHaveBeenCalledTimes(3);
  });

  it('ne charge rien tant qu’il est inactif, puis charge dès qu’il le devient', () => {
    actif.set(false);
    creer();
    venteCourante.set(5);
    TestBed.tick();
    changerVisibilite('visible');
    expect(charger).not.toHaveBeenCalled();

    actif.set(true);
    TestBed.tick();
    expect(charger).toHaveBeenCalledTimes(1);
  });

  it('recharge au retour sur l’onglet, pas en le quittant', () => {
    creer();
    changerVisibilite('hidden');
    expect(charger).toHaveBeenCalledTimes(1);
    changerVisibilite('visible');
    expect(charger).toHaveBeenCalledTimes(2);
  });

  it('cesse d’écouter l’onglet une fois le composant détruit', () => {
    const fixture = creer();
    fixture.destroy();
    changerVisibilite('visible');
    expect(charger).toHaveBeenCalledTimes(1);
  });
});
