import { calculerApercu, DASHBOARD_TEMPLATES } from './dashboard-templates';
import { findWidgetDefinition } from '../widgets/widget-registry';

describe('dashboard-templates', () => {
  it('chaque modèle ne cite que des widgets connus', () => {
    for (const template of DASHBOARD_TEMPLATES) {
      for (const item of template.items) {
        expect(findWidgetDefinition(item.widgetKey)).toBeDefined();
      }
    }
  });

  it('aucun modèle ne cite un widget absorbé par un autre', () => {
    for (const template of DASHBOARD_TEMPLATES) {
      expect(template.items.filter(item => findWidgetDefinition(item.widgetKey)?.remplacePar).map(i => i.widgetKey)).toEqual([]);
    }
  });

  it('les tuiles d’un modèle tiennent dans 12 colonnes et ne se chevauchent pas', () => {
    for (const template of DASHBOARD_TEMPLATES) {
      const occupees = new Set<string>();
      for (const item of template.items) {
        expect(item.x + item.w).toBeLessThanOrEqual(12);
        for (let x = item.x; x < item.x + item.w; x++) {
          for (let y = item.y; y < item.y + item.h; y++) {
            expect(occupees.has(`${x},${y}`)).toBe(false);
            occupees.add(`${x},${y}`);
          }
        }
      }
    }
  });

  it("l'aperçu place chaque tuile en proportion de la grille", () => {
    const compact = DASHBOARD_TEMPLATES.find(t => t.key === 'pharmacien-compact')!;
    const apercu = calculerApercu(compact);
    expect(apercu).toHaveLength(compact.items.length);
    // le bandeau occupe toute la largeur, en haut
    expect(apercu[0]).toMatchObject({ gauche: 0, haut: 0, largeur: 100 });
    for (const tuile of apercu) {
      expect(tuile.gauche + tuile.largeur).toBeLessThanOrEqual(100);
      expect(tuile.haut + tuile.hauteur).toBeLessThanOrEqual(100);
    }
  });
});
