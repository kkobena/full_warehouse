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
