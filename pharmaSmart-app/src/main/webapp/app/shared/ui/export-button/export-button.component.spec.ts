import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { AppExportFormat, ExportButtonComponent } from './export-button.component';

@Component({
  imports: [ExportButtonComponent],
  template: `<app-export-button [formats]="formats()" [menuContainer]="null" />`,
})
class TestHostComponent {
  readonly appels: string[] = [];
  readonly formats = signal<AppExportFormat[]>([{ label: 'PDF', command: () => this.appels.push('PDF') }]);
}

describe('ExportButtonComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [TestHostComponent] }).compileComponents();
  });

  const bouton = (racine: HTMLElement): HTMLButtonElement => racine.querySelector('button')!;

  it('un seul format : exporte au clic, sans menu, et nomme le format', () => {
    const fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();
    const racine = fixture.nativeElement as HTMLElement;

    expect(bouton(racine).textContent!.trim()).toBe('Exporter');
    expect(bouton(racine).getAttribute('aria-label')).toBe('Exporter (PDF)');
    expect(bouton(racine).classList).toContain('btn-outline-secondary');
    expect(racine.querySelector('[ngbdropdownmenu], .dropdown-menu')).toBeNull();

    bouton(racine).click();
    expect(fixture.componentInstance.appels).toEqual(['PDF']);
  });

  it('format donné par son libellé : émet le format choisi', () => {
    const fixture = TestBed.createComponent(ExportButtonComponent);
    fixture.componentRef.setInput('formats', ['CSV']);
    const emis: string[] = [];
    fixture.componentInstance.exporter.subscribe(f => emis.push(f));
    fixture.detectChanges();

    bouton(fixture.nativeElement as HTMLElement).click();
    expect(emis).toEqual(['CSV']);
  });

  it('sans format : ouvre la fenêtre de choix de l’écran', () => {
    const fixture = TestBed.createComponent(ExportButtonComponent);
    const emis: string[] = [];
    fixture.componentInstance.exporter.subscribe(f => emis.push(f));
    fixture.detectChanges();

    const b = bouton(fixture.nativeElement as HTMLElement);
    expect(b.textContent!.trim()).toBe('Exporter');
    expect(b.classList).toContain('btn-outline-secondary');
    b.click();
    expect(emis).toEqual(['']);
  });

  it('plusieurs formats : même apparence, le clic ouvre le menu des formats', () => {
    const fixture = TestBed.createComponent(TestHostComponent);
    const hote = fixture.componentInstance;
    hote.formats.set([
      { label: 'PDF', command: () => hote.appels.push('PDF') },
      { label: 'Excel', command: () => hote.appels.push('Excel') },
    ]);
    fixture.detectChanges();
    const racine = fixture.nativeElement as HTMLElement;

    expect(bouton(racine).textContent!.trim()).toBe('Exporter');
    expect(bouton(racine).classList).toContain('btn-outline-secondary');
    expect(hote.appels).toEqual([]);

    bouton(racine).click();
    fixture.detectChanges();
    const entrees = [...racine.querySelectorAll<HTMLButtonElement>('.dropdown-menu button')];
    expect(entrees.map(e => e.textContent!.trim())).toEqual(['PDF', 'Excel']);
    // `[class]` rend les classes dans l'ordre alphabétique : on compare l'ensemble.
    expect([...entrees[1].querySelector('i')!.classList].sort()).toEqual(['fa-file-excel', 'fa-solid']);

    entrees[1].click();
    expect(hote.appels).toEqual(['Excel']);
  });
});
