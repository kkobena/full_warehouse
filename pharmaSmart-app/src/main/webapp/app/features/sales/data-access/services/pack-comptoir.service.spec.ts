import { TestBed } from '@angular/core/testing';
import { Subject, of } from 'rxjs';
import { NotificationService } from '../../../../shared/services/notification.service';
import { PromotionApiService } from '../../../promotion/data-access/services/promotion-api.service';
import { IPackComptoir } from '../../../promotion/models/promotion.model';
import { SaleEvent } from '../store/sales.store';
import { SalesFacade } from '../facades/sales.facade';
import { PackComptoirService } from './pack-comptoir.service';

describe('PackComptoirService', () => {
  let events$: Subject<SaleEvent>;
  const pack: IPackComptoir = {
    promotionId: 9,
    libelle: 'Duo cheveux',
    prix: 8000,
    composants: [
      { produitId: 1, libelle: 'SHAMPOOING', regularUnitPrice: 5000, quantite: 1, itemQty: 1 },
      { produitId: 2, libelle: 'APRES-SHAMPOOING', regularUnitPrice: 4500, quantite: 2, itemQty: 1 },
    ],
  };
  let service: PackComptoirService;

  beforeEach(() => {
    events$ = new Subject<SaleEvent>();
    TestBed.configureTestingModule({
      providers: [
        PackComptoirService,
        { provide: SalesFacade, useValue: { events$ } },
        { provide: PromotionApiService, useValue: { pack: () => of(pack) } },
        { provide: NotificationService, useValue: { warning: jest.fn() } },
      ],
    });
    service = TestBed.inject(PackComptoirService);
  });

  it("attend la confirmation de chaque article avant d'ajouter le suivant", () => {
    const ajouts: [number, number][] = [];

    service.ajouter(pack, (produit, quantite) => ajouts.push([produit.id, quantite]));

    expect(ajouts).toEqual([[1, 1]]);

    events$.next({ type: 'PRODUCT_ADDED', seq: 8 });

    // Le second article part à sa quantité dans le pack, et seulement après la confirmation du premier.
    expect(ajouts).toEqual([
      [1, 1],
      [2, 2],
    ]);
  });

  it("ne perd pas une confirmation émise pendant l'envoi lui-même", () => {
    const ajouts: number[] = [];

    // Le bus ne rejoue rien : le service doit écouter AVANT d'envoyer l'article.
    service.ajouter(pack, produit => {
      ajouts.push(produit.id);
      events$.next({ type: 'PRODUCT_ADDED', seq: produit.id });
    });

    expect(ajouts).toEqual([1, 2]);
  });
});
