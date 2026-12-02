import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HttpResponse } from '@angular/common/http';
import { of } from 'rxjs';

import { AccountService } from 'app/core/auth/account.service';
import { Account } from 'app/core/auth/account.model';
import { DashboardService } from 'app/home/dashboard.service';
import { IDashboardAlertCount } from 'app/shared/model/dashboard-alert-count.model';
import { AlertBadgeService } from './alert-badge.service';

describe('AlertBadgeService', () => {
  let compte: ReturnType<typeof signal<Account | null>>;
  let getAlertCounts: jest.Mock;
  let service: AlertBadgeService;

  const reponse = (ruptureCount: number) => of(new HttpResponse<IDashboardAlertCount>({ body: { ruptureCount } as IDashboardAlertCount }));

  beforeEach(() => {
    compte = signal<Account | null>(null);
    getAlertCounts = jest.fn(() => reponse(14));
    TestBed.configureTestingModule({
      providers: [
        { provide: AccountService, useValue: { trackCurrentAccount: () => compte } },
        { provide: DashboardService, useValue: { getAlertCounts } },
      ],
    });
    service = TestBed.inject(AlertBadgeService);
  });

  afterEach(() => service.destroy());

  it('n’appelle pas le serveur tant que personne n’est connecté — l’écran de connexion affiche déjà la barre', () => {
    service.init();
    TestBed.flushEffects();

    expect(getAlertCounts).not.toHaveBeenCalled();
    expect(service.charge()).toBe(false);
  });

  it('charge les compteurs dès la connexion, sans attendre le tour suivant', () => {
    service.init();
    TestBed.flushEffects();

    compte.set({ login: 'admin' } as Account);
    TestBed.flushEffects();

    expect(getAlertCounts).toHaveBeenCalledTimes(1);
    expect(service.ruptureCount()).toBe(14);
    expect(service.charge()).toBe(true);
  });

  it('oublie les compteurs à la déconnexion', () => {
    compte.set({ login: 'admin' } as Account);
    service.init();
    TestBed.flushEffects();
    expect(service.ruptureCount()).toBe(14);

    compte.set(null);
    TestBed.flushEffects();

    expect(service.ruptureCount()).toBe(0);
    expect(service.charge()).toBe(false);
  });

  it('ne charge pas sans init(), même connecté', () => {
    compte.set({ login: 'admin' } as Account);
    TestBed.flushEffects();

    expect(getAlertCounts).not.toHaveBeenCalled();
  });
});
