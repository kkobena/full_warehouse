import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SalesHelpPanelComponent } from './sales-help-panel.component';

/** L'aide dit ce que fait la touche : en prévente, F9 passe la vente au comptoir, comme le bouton qui l'affiche. */
describe('SalesHelpPanelComponent', () => {
  let fixture: ComponentFixture<SalesHelpPanelComponent>;

  const actionDe = (touche: string): string | undefined => {
    fixture.detectChanges();
    const lignes = [...(fixture.nativeElement as HTMLElement).querySelectorAll('.help-row')];
    const ligne = lignes.find(l => [...l.querySelectorAll('kbd')].some(k => k.textContent?.trim() === touche));
    return ligne?.querySelector('dd')?.textContent?.trim();
  };

  beforeEach(() => {
    fixture = TestBed.createComponent(SalesHelpPanelComponent);
  });

  it('comptoir : F9 finalise', () => {
    expect(actionDe('F9')).toBe('Finaliser (payer)');
  });

  it('prévente : F9 passe en vente', () => {
    fixture.componentRef.setInput('document', true);
    expect(actionDe('F9')).toBe('Passer en vente');
  });

  it('proforma : F9 enregistre', () => {
    fixture.componentRef.setInput('document', true);
    fixture.componentRef.setInput('proforma', true);
    expect(actionDe('F9')).toBe('Enregistrer');
  });
});
