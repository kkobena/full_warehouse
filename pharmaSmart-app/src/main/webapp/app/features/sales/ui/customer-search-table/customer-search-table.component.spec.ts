import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { of } from 'rxjs';
import { ICustomer } from '../../../../shared/model';
import { CustomerSearchService } from '../../data-access/services/customer-search.service';
import { CustomerSearchTableComponent } from './customer-search-table.component';

const CLIENTS = [1, 2, 3].map(id => ({ id, code: `C${id}`, firstName: `NOM${id}`, lastName: 'X' }) as ICustomer);

describe('Recherche client — navigation au clavier', () => {
  let fixture: ComponentFixture<CustomerSearchTableComponent>;
  let element: HTMLElement;

  const champ = (): HTMLInputElement => element.querySelector('input')!;
  const lignes = (): HTMLElement[] => Array.from(element.querySelectorAll<HTMLElement>('tr.ligne-client'));
  const presser = (cible: HTMLElement, key: string, shiftKey = false): KeyboardEvent => {
    const event = new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true });
    cible.dispatchEvent(event);
    return event;
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CustomerSearchTableComponent],
      providers: [
        { provide: CustomerSearchService, useValue: { search: () => of(CLIENTS) } },
        { provide: NgbModal, useValue: {} },
      ],
    });
    fixture = TestBed.createComponent(CustomerSearchTableComponent);
    fixture.componentInstance.customers.set(CLIENTS);
    fixture.detectChanges();
    element = fixture.nativeElement as HTMLElement;
    document.body.appendChild(element);
  });

  afterEach(() => element.remove());

  it('Tab depuis la recherche va à la première ligne', () => {
    const event = presser(champ(), 'Tab');
    expect(event.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(lignes()[0]);
  });

  it('↓ depuis la recherche va aussi à la première ligne', () => {
    presser(champ(), 'ArrowDown');
    expect(document.activeElement).toBe(lignes()[0]);
  });

  it('Maj+Tab depuis la recherche garde le comportement du navigateur', () => {
    expect(presser(champ(), 'Tab', true).defaultPrevented).toBe(false);
  });

  it('laisse Tab au navigateur quand il n’y a pas de ligne', () => {
    fixture.componentInstance.customers.set([]);
    fixture.detectChanges();
    expect(presser(champ(), 'Tab').defaultPrevented).toBe(false);
  });

  it('↓ / ↑ passent de ligne en ligne, ↑ sur la première remonte à la recherche', () => {
    lignes()[0].focus();
    presser(lignes()[0], 'ArrowDown');
    expect(document.activeElement).toBe(lignes()[1]);
    presser(lignes()[1], 'End');
    expect(document.activeElement).toBe(lignes()[2]);
    presser(lignes()[2], 'ArrowDown');
    expect(document.activeElement).toBe(lignes()[2]);
    presser(lignes()[2], 'Home');
    presser(lignes()[0], 'ArrowUp');
    expect(document.activeElement).toBe(champ());
  });

  it('Entrée sur une ligne sélectionne le client', () => {
    const choisis: ICustomer[] = [];
    fixture.componentInstance.customerSelected.subscribe(c => choisis.push(c));
    presser(lignes()[1], 'Enter');
    expect(choisis).toEqual([CLIENTS[1]]);
  });

  it('les lignes sont dans l’ordre de tabulation, pas leur bouton ✓', () => {
    expect(lignes().every(l => l.tabIndex === 0)).toBe(true);
    expect(Array.from(element.querySelectorAll('tr.ligne-client button')).every(b => b.getAttribute('tabindex') === '-1')).toBe(true);
  });
});
