import { destinationDeLigne } from './lien-ligne';

describe('destinationDeLigne', () => {
  it('ouvre la fiche du produit', () => {
    expect(destinationDeLigne({ cible: 'produit', id: 12 })?.commandes).toEqual(['/produits', 12, 'edit']);
  });

  it('ouvre les différés du client, depuis la date du plus ancien', () => {
    expect(destinationDeLigne({ cible: 'differe-client', id: 7, du: '2026-10-02' })?.queryParams).toEqual({
      client: '7',
      du: '2026-10-02',
    });
  });

  it('ignore une cible inconnue ou une ligne sans lien', () => {
    expect(destinationDeLigne({ cible: 'fusee', id: 1 })).toBeNull();
    expect(destinationDeLigne(undefined)).toBeNull();
  });
});
