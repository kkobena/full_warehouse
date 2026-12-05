import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PastillesAltService } from '../../data-access/services/pastilles-alt.service';
import { DELAI_PASTILLES_MS, PastillesAltComponent } from './pastilles-alt.component';

/** Alt maintenu seul : les pastilles. Alt + lettre tapé d'un trait : rien ne clignote. */
describe('PastillesAltComponent', () => {
  let fixture: ComponentFixture<PastillesAltComponent>;
  let service: PastillesAltService;

  const touche = (type: 'keydown' | 'keyup', key: string, init: KeyboardEventInit = {}): KeyboardEvent => {
    const evenement = new KeyboardEvent(type, { key, bubbles: true, cancelable: true, ...init });
    window.dispatchEvent(evenement);
    return evenement;
  };

  beforeEach(() => {
    jest.useFakeTimers();
    fixture = TestBed.createComponent(PastillesAltComponent);
    service = TestBed.inject(PastillesAltService);
    jest.spyOn(service, 'afficher');
    jest.spyOn(service, 'masquer');
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    jest.useRealTimers();
  });

  it('affiche après un court appui sur Alt, masque au relâchement', () => {
    touche('keydown', 'Alt', { altKey: true });
    jest.advanceTimersByTime(DELAI_PASTILLES_MS - 1);
    expect(service.afficher).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(service.afficher).toHaveBeenCalledTimes(1);

    touche('keyup', 'Alt');
    expect(service.masquer).toHaveBeenCalled();
  });

  it('Alt + P tapé d’un trait : aucune pastille', () => {
    touche('keydown', 'Alt', { altKey: true });
    touche('keydown', 'p', { altKey: true });
    jest.advanceTimersByTime(DELAI_PASTILLES_MS * 2);
    expect(service.afficher).not.toHaveBeenCalled();
  });

  it('Alt avec Ctrl (AltGr) : aucune pastille', () => {
    touche('keydown', 'Alt', { altKey: true, ctrlKey: true });
    jest.advanceTimersByTime(DELAI_PASTILLES_MS * 2);
    expect(service.afficher).not.toHaveBeenCalled();
  });

  it('relâcher Alt après les pastilles n’active pas le menu du navigateur', () => {
    service.pastilles.set([{ touche: 'F', x: 0, y: 0 }]);
    const relachement = touche('keyup', 'Alt');
    expect(relachement.defaultPrevented).toBe(true);
  });
});
