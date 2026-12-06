import { HttpResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { AlertesOfficineService } from 'app/shared/alertes/alertes-officine.service';
import { BlobDownloadService } from 'app/shared/services/blob-download.service';
import { DashboardContext } from '../../data-access/dashboard-context';
import { DashboardLayoutApiService } from '../../data-access/services/dashboard-layout-api.service';
import { DashboardItem, FormatExportAccueil, RequeteRapportAccueil } from '../../models/dashboard.model';
import { resolvePeriod } from '../../models/period';
import { ExportAccueilComponent } from './export-accueil.component';

const ACCUEIL = 7;

/** Dans le désordre : l'export suit la grille (ligne, puis colonne). */
const TUILES: DashboardItem[] = [
  { id: 'b1', x: 0, y: 14, w: 12, h: 1, widgetKey: 'bandeau-alertes' },
  { id: 'n0', x: 0, y: 12, w: 4, h: 4, widgetKey: 'note', params: { text: '  ' } },
  { id: 'c1', x: 0, y: 8, w: 12, h: 8, widgetKey: 'caisses-du-jour', title: 'Mes caisses' },
  { id: 's2', x: 0, y: 6, w: 12, h: 2, widgetKey: 'titre-section', params: { text: 'Caisse' } },
  { id: 'top', x: 6, y: 2, w: 6, h: 10, widgetKey: 'top-produits', params: { viz: 'HBAR', limite: '10' } },
  { id: 'k2', x: 3, y: 2, w: 3, h: 4, widgetKey: 'ventes-annulees', params: { periode: 'TODAY' } },
  { id: 'k1', x: 0, y: 2, w: 3, h: 4, widgetKey: 'ca-net' },
  { id: 's1', x: 0, y: 0, w: 12, h: 2, widgetKey: 'titre-section', params: { text: 'Ventes' } },
];

describe("Export PDF de l'accueil", () => {
  let fixture: ComponentFixture<ExportAccueilComponent>;
  const telechargement = { downloadFromObservable: jest.fn() };
  const imprimerRapport = jest.fn((_id: number, _demande: RequeteRapportAccueil, _format?: FormatExportAccueil) =>
    of(new HttpResponse<Blob>()),
  );
  const alertesATraiter = signal([
    { code: 'RUPTURE', libelle: 'produits en rupture', detail: '', icone: '', gravite: 'CRITIQUE', nombre: 14, contexte: null, lien: null },
  ]);

  async function creer(items: DashboardItem[] = TUILES): Promise<HTMLElement> {
    await TestBed.configureTestingModule({
      imports: [ExportAccueilComponent],
      providers: [
        DashboardContext,
        { provide: DashboardLayoutApiService, useValue: { imprimerRapport } },
        { provide: BlobDownloadService, useValue: telechargement },
        { provide: AlertesOfficineService, useValue: { alertesATraiter } },
      ],
    }).compileComponents();
    const context = TestBed.inject(DashboardContext);
    context.period.set('THIS_MONTH');
    context.comparaison.set('N1');
    fixture = TestBed.createComponent(ExportAccueilComponent);
    fixture.componentRef.setInput('accueilId', ACCUEIL);
    fixture.componentRef.setInput('items', items);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  /** Ouvre la fenêtre ; ngModel écrit l'état des cases après coup : on l'attend avant de cliquer. */
  async function ouvrir(element: HTMLElement): Promise<void> {
    element.querySelector<HTMLButtonElement>('app-export-button button')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function exporter(): RequeteRapportAccueil {
    document.querySelector<HTMLButtonElement>('.modal-footer app-button:last-child button')!.click();
    fixture.detectChanges();
    return imprimerRapport.mock.calls.at(-1)![1];
  }

  /** Les cases des tuiles, hors « Tout sélectionner ». */
  function cases(): HTMLInputElement[] {
    return [...document.querySelectorAll<HTMLInputElement>('.modal-body .tuiles-liste input[type="checkbox"]')];
  }

  beforeEach(() => {
    telechargement.downloadFromObservable.mockReset();
    imprimerRapport.mockClear();
    try {
      localStorage.clear();
    } catch {
      // Stockage indisponible : rien à vider
    }
  });

  afterEach(() => {
    document.querySelectorAll('ngb-modal-window, ngb-modal-backdrop').forEach(noeud => noeud.remove());
  });

  it("n'offre pas le bouton sans tuile à imprimer", async () => {
    // Un titre de section n'est pas une tuile, une note vide n'a rien à dire
    const element = await creer([TUILES[1], TUILES[3]]);

    expect(element.querySelector('app-export-button')).toBeNull();
  });

  it('propose les tuiles par section, dans l’ordre de la grille, sans case pour les titres', async () => {
    await ouvrir(await creer());

    const sections = [...document.querySelectorAll('.modal-body .tuiles-liste h3')].map(titre => titre.textContent?.trim());
    const libelles = [...document.querySelectorAll('.modal-body .tuiles-liste app-checkbox')].map(c => c.textContent?.trim());
    expect(sections).toEqual(['Ventes', 'Caisse']);
    expect(libelles).toEqual(['CA net', 'Ventes annulées', 'Meilleures ventes', 'Mes caisses', "Bandeau d'alertes"]);
  });

  it("coche tout par défaut et décrit chaque tuile comme l'écran l'affiche", async () => {
    await ouvrir(await creer());

    const demande = exporter();

    const mois = resolvePeriod('THIS_MONTH');
    const jour = resolvePeriod('TODAY');
    expect(demande).toEqual({
      du: mois.start,
      au: mois.end,
      comparaison: 'N1',
      tuiles: [
        { id: 'k1', titre: 'CA net', visualisation: 'KPI', du: mois.start, au: mois.end, sensFavorable: 'HAUSSE', colonnesGraphe: null },
        // Période propre à la tuile, et une baisse des annulations est favorable
        {
          id: 'k2',
          titre: 'Ventes annulées',
          visualisation: 'KPI',
          du: jour.start,
          au: jour.end,
          sensFavorable: 'BAISSE',
          colonnesGraphe: null,
        },
        {
          id: 'top',
          titre: 'Meilleures ventes',
          visualisation: 'HBAR',
          du: mois.start,
          au: mois.end,
          sensFavorable: null,
          colonnesGraphe: ['montant'],
        },
        // Hors période : ni dates ni comparaison
        { id: 'c1', titre: 'Mes caisses', visualisation: 'TABLE', du: null, au: null, sensFavorable: null, colonnesGraphe: null },
        { id: 'b1', titre: "Bandeau d'alertes", visualisation: null, du: null, au: null, sensFavorable: null, colonnesGraphe: null },
      ],
      alertes: [{ libelle: 'produits en rupture', nombre: 14, gravite: 'CRITIQUE', contexte: null }],
    });
    expect(imprimerRapport).toHaveBeenCalledWith(ACCUEIL, demande, 'pdf');
    expect(telechargement.downloadFromObservable).toHaveBeenCalledWith(
      expect.anything(),
      `accueil-${mois.start}-${mois.end}`,
      'pdf',
      expect.any(Function),
      expect.any(Function),
    );
  });

  it('retient la sélection de cet accueil pour le prochain export', async () => {
    const element = await creer();
    await ouvrir(element);
    cases()[2].click(); // Meilleures ventes
    cases()[4].click(); // Bandeau d'alertes
    fixture.detectChanges();

    const premiere = exporter();
    expect(premiere.tuiles.map(tuile => tuile.id)).toEqual(['k1', 'k2', 'c1']);
    // Le bandeau décoché, ses alertes ne partent pas
    expect(premiere.alertes).toBeNull();
    expect(JSON.parse(localStorage.getItem(`accueil-export-selection:${ACCUEIL}`)!)).toEqual(['k1', 'k2', 'c1']);

    await ouvrir(element);
    expect(exporter().tuiles.map(tuile => tuile.id)).toEqual(['k1', 'k2', 'c1']);
  });

  it('oublie une tuile retenue qui a quitté l’accueil, et coche tout si plus rien ne vaut', async () => {
    localStorage.setItem(`accueil-export-selection:${ACCUEIL}`, JSON.stringify(['tuile-retiree']));
    await ouvrir(await creer());

    expect(exporter().tuiles).toHaveLength(5);
  });

  it('exporte en Excel les mêmes tuiles, et retient le format pour le prochain export', async () => {
    const element = await creer();
    await ouvrir(element);
    document.querySelectorAll<HTMLInputElement>('.format-export input[type="radio"]')[1].click();
    fixture.detectChanges();

    const demande = exporter();

    expect(demande.tuiles).toHaveLength(5);
    expect(imprimerRapport).toHaveBeenLastCalledWith(ACCUEIL, demande, 'xlsx');
    expect(telechargement.downloadFromObservable).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.stringMatching(/^accueil-/),
      'excel',
      expect.any(Function),
      expect.any(Function),
    );
    expect(localStorage.getItem('accueil-export-format')).toBe('xlsx');

    await ouvrir(element);
    expect(document.querySelectorAll<HTMLInputElement>('.format-export input[type="radio"]')[1].checked).toBe(true);
    exporter();
    expect(imprimerRapport).toHaveBeenLastCalledWith(ACCUEIL, expect.anything(), 'xlsx');
  });

  it('décoche tout, et n’exporte rien sans tuile cochée', async () => {
    await ouvrir(await creer());
    // La case « Tout sélectionner » est hors de .tuiles-liste
    document.querySelector<HTMLInputElement>('.modal-body > div input[type="checkbox"]')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(cases().every(c => !c.checked)).toBe(true);
    expect(document.querySelector<HTMLButtonElement>('.modal-footer app-button:last-child button')!.disabled).toBe(true);
  });
});
