import { TestBed } from '@angular/core/testing';
import { Location } from '@angular/common';
import { signal } from '@angular/core';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { of } from 'rxjs';
import { AccountService } from 'app/core/auth/account.service';
import { DashboardResolverService } from 'app/core/auth/dashboard-resolver.service';
import { NgbConfirmDialogService } from 'app/shared/dialog/ngb-confirm-dialog/ngb-confirm-dialog.directive';
import { NotificationService } from 'app/shared/services/notification.service';
import { IDashboardLayout } from 'app/shared/model/dashboard-layout.model';
import { DashboardFacade } from './dashboard.facade';
import { DashboardStore } from '../store/dashboard.store';
import { DashboardContext } from '../dashboard-context';
import { DashboardLayoutApiService } from '../services/dashboard-layout-api.service';
import { DashboardWidgetApiService } from '../services/dashboard-widget-api.service';
import { QuitterEditionModalComponent } from '../../ui/quitter-edition-modal/quitter-edition-modal.component';

describe('DashboardFacade — « Terminer »', () => {
  const enregistre: IDashboardLayout = {
    id: 7,
    name: 'Pilotage officine',
    userLogin: 'admin',
    layoutConfig: JSON.stringify({ version: 2, items: [{ id: 'a', widgetKey: 'note', x: 0, y: 0, w: 3, h: 2 }] }),
  };
  let facade: DashboardFacade;
  let store: InstanceType<typeof DashboardStore>;
  let choix: Promise<unknown>;
  const modal = { open: jest.fn(() => ({ result: choix })) };
  const layoutApi = { update: jest.fn(() => of({ body: enregistre })) };

  beforeEach(() => {
    modal.open.mockClear();
    layoutApi.update.mockClear();
    TestBed.configureTestingModule({
      providers: [
        DashboardFacade,
        DashboardStore,
        DashboardContext,
        { provide: NgbModal, useValue: modal },
        { provide: DashboardLayoutApiService, useValue: layoutApi },
        { provide: DashboardWidgetApiService, useValue: {} },
        { provide: NgbConfirmDialogService, useValue: {} },
        { provide: NotificationService, useValue: { success: jest.fn(), error: jest.fn(), info: jest.fn() } },
        { provide: DashboardResolverService, useValue: { reload: () => of(null) } },
        { provide: Location, useValue: { replaceState: jest.fn() } },
        { provide: AccountService, useValue: { trackCurrentAccount: () => signal({ login: 'admin', authorities: [] }) } },
      ],
    });
    facade = TestBed.inject(DashboardFacade);
    store = facade.store;
    store.open(enregistre, [{ id: 'a', widgetKey: 'note', x: 0, y: 0, w: 3, h: 2 }]);
    store.setEditMode(true);
  });

  it('sans modification, termine sans rien demander', () => {
    facade.toggleEditMode();
    expect(modal.open).not.toHaveBeenCalled();
    expect(store.editMode()).toBe(false);
  });

  it('avec des modifications, demande quoi en faire', () => {
    store.markDirty();
    choix = new Promise(() => undefined);
    facade.toggleEditMode();
    expect(modal.open).toHaveBeenCalledWith(QuitterEditionModalComponent, expect.anything());
    expect(store.editMode()).toBe(true);
  });

  it('« Enregistrer et terminer » enregistre, puis ferme l’édition', async () => {
    store.markDirty();
    choix = Promise.resolve('enregistrer');
    facade.toggleEditMode();
    await choix;
    expect(layoutApi.update).toHaveBeenCalled();
    expect(store.dirty()).toBe(false);
    expect(store.editMode()).toBe(false);
  });

  it('« Abandonner » revient à la version enregistrée', async () => {
    store.addWidget({ key: 'note', label: 'Note', defaultSize: { w: 3, h: 2 } } as never);
    expect(store.items()).toHaveLength(2);
    choix = Promise.resolve('abandonner');
    facade.toggleEditMode();
    await choix;
    expect(store.items()).toHaveLength(1);
    expect(store.dirty()).toBe(false);
    expect(store.editMode()).toBe(false);
  });

  it('« Continuer l’édition » ne change rien', async () => {
    store.markDirty();
    choix = Promise.reject(new Error('fermée'));
    facade.toggleEditMode();
    await choix.catch(() => undefined);
    expect(store.editMode()).toBe(true);
    expect(store.dirty()).toBe(true);
  });
});
