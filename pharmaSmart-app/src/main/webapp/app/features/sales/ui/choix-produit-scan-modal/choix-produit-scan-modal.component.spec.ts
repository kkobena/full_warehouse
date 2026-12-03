import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { ProduitSearch } from '../../../../shared/model';
import { ChoixProduitScanModalComponent } from './choix-produit-scan-modal.component';

/** Un code scanné désigne plusieurs produits : le caissier choisit, rien n'est ajouté d'office. */
describe('ChoixProduitScanModalComponent', () => {
  let fixture: ComponentFixture<ChoixProduitScanModalComponent>;
  const activeModal = { close: jest.fn(), dismiss: jest.fn() };

  const produit = (id: number, libelle: string, stock = 5): ProduitSearch =>
    ({
      id,
      libelle,
      totalQuantity: stock,
      regularUnitPrice: 1000,
      fournisseurProduit: { codeCip: `CIP${id}` },
    }) as unknown as ProduitSearch;
  const produits = [produit(1, 'DOLIPRANE 500MG'), produit(2, 'DOLIPRANE 1000MG', 0), produit(3, 'DOLIPRANE SIROP')];

  function ouvrir(): HTMLElement {
    fixture = TestBed.createComponent(ChoixProduitScanModalComponent);
    Object.assign(fixture.componentInstance, { code: '3400930000000', produits });
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const options = (el: HTMLElement): HTMLButtonElement[] => Array.from(el.querySelectorAll<HTMLButtonElement>('[data-produit]'));
  const taper = (el: HTMLElement, key: string): boolean => el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));

  beforeEach(() => {
    jest.clearAllMocks();
    TestBed.configureTestingModule({
      imports: [ChoixProduitScanModalComponent],
      providers: [{ provide: NgbActiveModal, useValue: activeModal }],
    });
  });

  it('liste chaque produit avec son code, son stock et le code scanné', () => {
    const el = ouvrir();

    expect(options(el)).toHaveLength(3);
    expect(el.textContent).toContain('3400930000000');
    expect(options(el)[0].textContent).toContain('CIP1');
    expect(options(el)[1].textContent).toContain('Stock : 0');
  });

  it('ferme avec le produit cliqué', () => {
    const el = ouvrir();

    options(el)[1].click();

    expect(activeModal.close).toHaveBeenCalledWith(produits[1]);
  });

  it('choisit directement au clavier avec les touches 1 à 9', () => {
    const el = ouvrir();

    taper(el, '3');

    expect(activeModal.close).toHaveBeenCalledWith(produits[2]);
  });

  it('ignore une touche qui ne désigne aucun produit', () => {
    const el = ouvrir();

    taper(el, '7');

    expect(activeModal.close).not.toHaveBeenCalled();
  });

  it('descend dans la liste avec les flèches', () => {
    const el = ouvrir();
    document.body.appendChild(el);

    taper(el, 'ArrowDown');
    expect(document.activeElement).toBe(options(el)[0]);
    taper(el, 'ArrowDown');
    expect(document.activeElement).toBe(options(el)[1]);

    el.remove();
  });

  it("n'ajoute rien sur Annuler", () => {
    const el = ouvrir();

    el.querySelector<HTMLButtonElement>('[data-action="annuler"] button')!.click();

    expect(activeModal.close).not.toHaveBeenCalled();
    expect(activeModal.dismiss).toHaveBeenCalled();
  });
});
