import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { SaleCustomerFacade } from '../../data-access/facades/sale-customer.facade';
import { SalesStore } from '../../data-access/store/sales.store';
import { RechercheClientComptoirService } from '../../data-access/services/recherche-client-comptoir.service';
import { CustomerOverlayPanelComponent } from './customer-overlay-panel.component';

/** F4 au comptant : le raccourci du formulaire de vente ouvre la recherche client du panneau de l'en-tête. */
describe('CustomerOverlayPanelComponent', () => {
  let fixture: ComponentFixture<CustomerOverlayPanelComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CustomerOverlayPanelComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: SalesStore, useValue: { selectedCustomer: signal(null) } },
        { provide: SaleCustomerFacade, useValue: { setCustomer: jest.fn(), removeCustomer: jest.fn() } },
      ],
    });
    fixture = TestBed.createComponent(CustomerOverlayPanelComponent);
    fixture.detectChanges();
  });

  afterEach(() => document.querySelectorAll('ngb-popover-window').forEach(p => p.remove()));

  it('affiche F4 à côté de « Sélectionner un client »', () => {
    const placeholder = (fixture.nativeElement as HTMLElement).querySelector('.customer-placeholder');
    expect(placeholder?.querySelector('kbd')?.textContent?.trim()).toBe('F4');
  });

  it('ouvre la recherche client à la demande du formulaire (F4)', () => {
    expect(document.querySelector('ngb-popover-window')).toBeNull();
    TestBed.inject(RechercheClientComptoirService).ouvrir();
    fixture.detectChanges();
    expect(document.querySelector('ngb-popover-window')).not.toBeNull();
  });
});
