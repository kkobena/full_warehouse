import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { AlertesOfficineService } from 'app/shared/alertes/alertes-officine.service';
import { AlerteOfficine, GraviteAlerte } from 'app/shared/alertes/alertes-officine.model';
import { DashboardItem } from '../../models/dashboard.model';
import { BandeauAlertesWidgetComponent } from './bandeau-alertes-widget.component';

describe('BandeauAlertesWidgetComponent', () => {
  let aTraiter: ReturnType<typeof signal<AlerteOfficine[]>>;
  let charge: ReturnType<typeof signal<boolean>>;
  const ouvrirPanneau = jest.fn();

  const alerte = (code: string, gravite: GraviteAlerte, nombre: number): AlerteOfficine => ({
    code,
    libelle: code,
    detail: `détail ${code}`,
    icone: 'fa-solid fa-bell',
    gravite,
    nombre,
    contexte: null,
    lien: { route: [`/${code}`] },
  });

  const rendre = (editMode = false): HTMLElement => {
    const fixture = TestBed.createComponent(BandeauAlertesWidgetComponent);
    fixture.componentRef.setInput('item', { widgetKey: 'bandeau-alertes' } as DashboardItem);
    fixture.componentRef.setInput('editMode', editMode);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  beforeEach(() => {
    aTraiter = signal<AlerteOfficine[]>([]);
    charge = signal(true);
    TestBed.configureTestingModule({
      imports: [BandeauAlertesWidgetComponent],
      providers: [
        provideRouter([]),
        {
          provide: AlertesOfficineService,
          useValue: { alertesATraiter: aTraiter, alertes: aTraiter, disponible: signal(true), charge, ouvrirPanneau },
        },
      ],
    });
  });

  it('range les cartes en deux groupes titrés, critique puis à traiter', () => {
    aTraiter.set([alerte('ruptures', 'CRITIQUE', 282), alerte('a-commander', 'A_TRAITER', 68), alerte('perimes', 'CRITIQUE', 4)]);

    const element = rendre();

    const critique = element.querySelector('.groupe-critique')!;
    expect(critique.querySelector('.groupe-titre')!.textContent).toContain('Critique');
    expect(Array.from(critique.querySelectorAll('.carte-nombre')).map(n => n.textContent)).toEqual(['282', '4']);
    expect(element.querySelector('.groupe-a-traiter .carte-libelle')!.textContent).toBe('a-commander');
  });

  it('donne à chaque groupe une largeur proportionnelle à son nombre de cartes', () => {
    aTraiter.set([alerte('ruptures', 'CRITIQUE', 1), alerte('a', 'A_TRAITER', 1), alerte('b', 'A_TRAITER', 1)]);

    const element = rendre();

    expect(element.querySelector<HTMLElement>('.groupe-critique')!.style.flexGrow).toBe('1');
    expect(element.querySelector<HTMLElement>('.groupe-a-traiter')!.style.flexGrow).toBe('2');
  });

  it('ne rend pas de groupe vide, et dit « Rien d’urgent » quand tout est traité', () => {
    const element = rendre();

    expect(element.querySelector('.groupe')).toBeNull();
    expect(element.querySelector('.bandeau-vide')!.textContent).toContain("Rien d'urgent");
  });

  it('rend chaque carte cliquable vers l’écran qui traite l’alerte', () => {
    aTraiter.set([alerte('ruptures', 'CRITIQUE', 3)]);

    expect(rendre().querySelector('a.carte')!.getAttribute('href')).toBe('/ruptures');
  });

  it('ouvre le panneau depuis « Tout voir »', () => {
    aTraiter.set([alerte('ruptures', 'CRITIQUE', 3)]);

    rendre().querySelector<HTMLButtonElement>('.tout-voir')!.click();

    expect(ouvrirPanneau).toHaveBeenCalled();
  });

  it('dans l’éditeur, ne navigue pas et masque « Tout voir »', () => {
    aTraiter.set([alerte('ruptures', 'CRITIQUE', 3)]);

    const element = rendre(true);

    expect(element.querySelector('a.carte')).toBeNull();
    expect(element.querySelector('.carte-statique')).not.toBeNull();
    expect(element.querySelector('.tout-voir')).toBeNull();
  });
});
