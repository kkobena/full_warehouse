import { TestBed } from '@angular/core/testing';
import { PastillesAltService } from './pastilles-alt.service';

/** Une pastille n'apparaît que si l'élément est visible ET que l'écran écoute vraiment la touche. */
describe('PastillesAltService', () => {
  let service: PastillesAltService;
  const elements: HTMLElement[] = [];

  const element = (rect: Partial<DOMRect>): HTMLElement => {
    const el = document.createElement('button');
    document.body.appendChild(el);
    jest
      .spyOn(el, 'getBoundingClientRect')
      .mockReturnValue({ left: 10, top: 20, right: 90, bottom: 60, width: 80, height: 40, ...rect } as DOMRect);
    elements.push(el);
    return el;
  };

  beforeEach(() => {
    service = TestBed.inject(PastillesAltService);
  });

  afterEach(() => elements.splice(0).forEach(el => el.remove()));

  it('place la pastille au milieu du bord gauche d’un élément visible dont la touche est écoutée', () => {
    service.enregistrerCible(element({}), 'f');
    service.declarer({}, ['f']);
    service.afficher();
    expect(service.pastilles()).toEqual([{ touche: 'F', x: 10, y: 40 }]);
  });

  it('rien pour une touche que l’écran n’écoute pas, ni pour un élément masqué', () => {
    const proprietaire = {};
    service.enregistrerCible(element({}), 'R');
    service.enregistrerCible(element({ width: 0, height: 0 }), 'P');
    service.declarer(proprietaire, ['P']);
    service.afficher();
    expect(service.pastilles()).toEqual([]);
  });

  it('retirer la déclaration (écran détruit) ou masquer efface les pastilles', () => {
    const proprietaire = {};
    service.enregistrerCible(element({}), 'S');
    service.declarer(proprietaire, ['s']);
    service.afficher();
    expect(service.pastilles().length).toBe(1);

    service.masquer();
    expect(service.pastilles()).toEqual([]);

    service.retirerDeclaration(proprietaire);
    service.afficher();
    expect(service.pastilles()).toEqual([]);
  });
});
