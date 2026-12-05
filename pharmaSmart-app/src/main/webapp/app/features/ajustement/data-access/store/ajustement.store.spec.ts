import { TestBed } from '@angular/core/testing';
import { AjustementStore } from './ajustement.store';

describe('AjustementStore', () => {
  let store: InstanceType<typeof AjustementStore>;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [AjustementStore] });
    store = TestBed.inject(AjustementStore);
  });

  describe("bus d'évènements", () => {
    it('mémorise le dernier évènement, numéroté', () => {
      store.emitEvent('LINE_ADDED');
      const premier = store.lastEvent()!.seq;
      store.emitEvent('ERROR', 'Stock insuffisant');

      expect(store.lastEvent()).toEqual({ type: 'ERROR', payload: 'Stock insuffisant', seq: premier + 1 });
    });

    // Avec `toObservable(lastEvent)`, deux évènements du même tick n'en livraient qu'un : deux échecs
    // successifs ne produisaient qu'une notification.
    it('livre chaque évènement à ses abonnés, même deux dans le même tick', () => {
      const recus: string[] = [];
      const abonnement = store.events$.subscribe(e => recus.push(e.type));

      store.emitEvent('ERROR', 'a');
      store.emitEvent('ERROR', 'b');
      TestBed.tick();

      expect(recus).toEqual(['ERROR', 'ERROR']);
      abonnement.unsubscribe();
    });

    // Le store vit à la racine : un formulaire rouvert recevait sinon l'événement de la saisie précédente.
    it('ne rejoue pas un évènement passé à un abonné tardif', () => {
      store.emitEvent('AJUST_FINALIZED');
      const recus: string[] = [];
      const abonnement = store.events$.subscribe(e => recus.push(e.type));
      TestBed.tick();

      expect(recus).toEqual([]);
      abonnement.unsubscribe();
    });
  });
});
