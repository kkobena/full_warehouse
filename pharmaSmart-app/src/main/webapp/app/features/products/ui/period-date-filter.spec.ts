import { DEFAULT_PERIOD_SHORTCUTS } from './period-date-filter';

describe('raccourcis de période de la fiche produit', () => {
  // Mardi 1er décembre 2026
  const mardi = new Date(2026, 11, 1, 10, 5);
  const bornes = (key: string): [string, string] => {
    const { start, end } = DEFAULT_PERIOD_SHORTCUTS.find(s => s.key === key)!.bornes(mardi);
    return [start, end];
  };

  it('« Hier » ne couvre que la journée d’hier', () => {
    expect(bornes('yesterday')).toEqual(['2026-11-30', '2026-11-30']);
  });

  it('« 7 j », « 3 mois » et « 1 an » couvrent exactement 7, 90 et 365 jours', () => {
    expect(bornes('7d')).toEqual(['2026-11-25', '2026-12-01']);
    expect(bornes('3m')).toEqual(['2026-09-03', '2026-12-01']);
    expect(bornes('1y')).toEqual(['2025-12-02', '2026-12-01']);
  });

  it('« Ce mois » part du 1er', () => {
    expect(bornes('month')).toEqual(['2026-12-01', '2026-12-01']);
  });
});
