import { parseLayoutConfig, serializeLayoutConfig, versLignesFines } from './layout-config';
import { DashboardItem } from './dashboard.model';

describe('layout-config', () => {
  const note: DashboardItem = { id: 'a', x: 0, y: 0, w: 4, h: 2, widgetKey: 'note', params: { text: 'Bonjour' } };

  it('relit ce qu’il a écrit', () => {
    const { config, legacyItemsDropped } = parseLayoutConfig(serializeLayoutConfig([note]));
    expect(config.version).toBe(3);
    expect(config.items).toEqual([{ ...note, title: undefined }]);
    expect(legacyItemsDropped).toBe(0);
  });

  it('écarte les tuiles de l’ancien format, qui n’avaient pas de widgetKey', () => {
    const ancien = JSON.stringify({
      items: [
        { id: 'w1', x: 0, y: 0, w: 4, h: 3, widget: { type: 'KPI_CARD', title: 'Widget' } },
        { id: 'w2', x: 4, y: 0, w: 4, h: 3, widgetKey: 'note' },
      ],
    });
    const { config, legacyItemsDropped } = parseLayoutConfig(ancien);
    expect(config.items.map(i => i.id)).toEqual(['w2']);
    expect(legacyItemsDropped).toBe(1);
  });

  it('rend un dashboard vide sur une configuration absente ou illisible', () => {
    expect(parseLayoutConfig(undefined).config.items).toEqual([]);
    expect(parseLayoutConfig('{pas du json').config.items).toEqual([]);
    expect(parseLayoutConfig('{"items": "non"}').config.items).toEqual([]);
  });

  it('corrige les positions invalides et attribue un identifiant manquant', () => {
    const { config } = parseLayoutConfig(JSON.stringify({ items: [{ widgetKey: 'note', x: -3, y: 'haut', w: 2.6 }] }));
    const [item] = config.items;
    expect(item.id).toMatch(/^w-/);
    // sans version : format 2, la hauteur par défaut (3 lignes de 80 px) devient 6 lignes de 40 px
    expect(item).toMatchObject({ x: 0, y: 0, w: 3, h: 6 });
  });

  describe('format 2 → 3 (lignes de 80 → 40 px)', () => {
    it('double chaque ligne, sauf celle du seul bandeau d’alertes', () => {
      const v2 = [
        { widgetKey: 'bandeau-alertes', x: 0, y: 0, w: 12, h: 1 },
        { widgetKey: 'synthese-activite', x: 0, y: 1, w: 6, h: 2 },
        { widgetKey: 'sante-stock', x: 6, y: 1, w: 6, h: 4 },
        { widgetKey: 'note', x: 0, y: 3, w: 6, h: 2 },
      ];
      expect(versLignesFines(v2).map(({ y, h }) => ({ y, h }))).toEqual([
        { y: 0, h: 1 },
        { y: 1, h: 4 },
        { y: 1, h: 8 },
        { y: 5, h: 4 },
      ]);
    });

    it('ne convertit pas une configuration déjà au format 3', () => {
      const v3 = JSON.stringify({ version: 3, items: [{ id: 'a', widgetKey: 'note', x: 0, y: 1, w: 4, h: 4 }] });
      expect(parseLayoutConfig(v3).config.items[0]).toMatchObject({ y: 1, h: 4 });
    });

    it('convertit une configuration au format 2 à la lecture', () => {
      const v2 = JSON.stringify({
        version: 2,
        items: [
          { id: 'b', widgetKey: 'bandeau-alertes', x: 0, y: 0, w: 12, h: 1 },
          { id: 'n', widgetKey: 'note', x: 0, y: 1, w: 4, h: 2 },
        ],
      });
      expect(parseLayoutConfig(v2).config.items.map(({ y, h }) => ({ y, h }))).toEqual([
        { y: 0, h: 1 },
        { y: 1, h: 4 },
      ]);
    });
  });
});
