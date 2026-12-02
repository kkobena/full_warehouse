import { calculerReference, formaterBornes, parseContextSettings, resolvePeriod } from './period';

describe('period', () => {
  const lundi28Septembre = new Date(2026, 8, 28, 15, 30);

  it.each([
    ['TODAY', '2026-09-28', '2026-09-28'],
    ['YESTERDAY', '2026-09-27', '2026-09-27'],
    ['THIS_WEEK', '2026-09-28', '2026-09-28'],
    ['LAST_7_DAYS', '2026-09-22', '2026-09-28'],
    ['LAST_30_DAYS', '2026-08-30', '2026-09-28'],
    ['THIS_MONTH', '2026-09-01', '2026-09-28'],
    ['LAST_MONTH', '2026-08-01', '2026-08-31'],
    ['THIS_QUARTER', '2026-07-01', '2026-09-28'],
    ['THIS_YEAR', '2026-01-01', '2026-09-28'],
  ] as const)('%s va du %s au %s', (preset, start, end) => {
    expect(resolvePeriod(preset, lundi28Septembre)).toEqual({ start, end });
  });

  it('cette semaine part du lundi, même un dimanche', () => {
    expect(resolvePeriod('THIS_WEEK', new Date(2026, 9, 4))).toEqual({ start: '2026-09-28', end: '2026-10-04' });
  });

  it('le mois dernier de janvier est décembre de l’année précédente', () => {
    expect(resolvePeriod('LAST_MONTH', new Date(2026, 0, 15))).toEqual({ start: '2025-12-01', end: '2025-12-31' });
  });

  it('remplace une configuration inconnue par les valeurs par défaut', () => {
    expect(parseContextSettings({ period: 'HIER_SOIR', refreshSeconds: 7 })).toEqual({
      period: 'TODAY',
      refreshSeconds: 0,
      comparaison: 'AUTO',
    });
    expect(parseContextSettings({ period: 'THIS_MONTH', refreshSeconds: 300 })).toEqual({
      period: 'THIS_MONTH',
      refreshSeconds: 300,
      comparaison: 'AUTO',
    });
    expect(parseContextSettings(undefined)).toEqual({ period: 'TODAY', refreshSeconds: 0, comparaison: 'AUTO' });
  });

  it('garde la comparaison enregistrée, et ignore une valeur inconnue', () => {
    expect(parseContextSettings({ period: 'TODAY', refreshSeconds: 0, comparaison: 'N1' }).comparaison).toBe('N1');
    expect(parseContextSettings({ period: 'TODAY', refreshSeconds: 0, comparaison: 'HIER' }).comparaison).toBe('AUTO');
  });

  // Repris de l'accueil (home-base), qui utilise désormais ce module.
  describe('référence de comparaison', () => {
    // Mardi 1er décembre 2026, 10 h 05.
    const mardi = new Date(2026, 11, 1, 10, 5, 42);

    it('« Aujourd’hui » se compare au mardi précédent, à la même heure', () => {
      expect(formaterBornes('TODAY', mardi)).toEqual({ fromDate: '2026-12-01', toDate: '2026-12-01' });
      expect(calculerReference('TODAY', mardi)).toEqual({
        fromDate: '2026-11-24',
        toDate: '2026-11-24',
        heureMax: '10:05',
        designation: 'mar. 24 nov. à 10 h 05',
        unJour: true,
      });
    });

    it('« Hier » se compare au même jour de la semaine d’avant, journée entière', () => {
      const reference = calculerReference('YESTERDAY', mardi);
      expect(reference.fromDate).toBe('2026-11-23');
      expect(reference.heureMax).toBeUndefined();
      expect(reference.designation).toBe('lun. 23 nov.');
    });

    it('la semaine part du lundi et se compare à la même portion de la précédente', () => {
      const dimanche = new Date(2026, 11, 6, 18, 0);
      expect(formaterBornes('THIS_WEEK', dimanche)).toEqual({ fromDate: '2026-11-30', toDate: '2026-12-06' });
      const reference = calculerReference('THIS_WEEK', dimanche);
      expect([reference.fromDate, reference.toDate]).toEqual(['2026-11-23', '2026-11-29']);
      expect(reference.designation).toBe('23 nov. – 29 nov. à 18 h 00');
    });

    it('le mois à date se compare au mois précédent, borné à sa longueur', () => {
      const le31Mars = new Date(2026, 2, 31, 9, 0);
      expect(formaterBornes('THIS_MONTH', le31Mars)).toEqual({ fromDate: '2026-03-01', toDate: '2026-03-31' });
      const reference = calculerReference('THIS_MONTH', le31Mars);
      expect([reference.fromDate, reference.toDate]).toEqual(['2026-02-01', '2026-02-28']);
    });

    it('l’année à date se compare aux mêmes dates de l’an dernier, année affichée', () => {
      const reference = calculerReference('THIS_YEAR', mardi);
      expect([reference.fromDate, reference.toDate]).toEqual(['2025-01-01', '2025-12-01']);
      expect(reference.designation).toBe('1 janv. – 1 déc. 2025 à 10 h 05');
    });

    it('7 derniers jours : 7 jours exactement, comparés aux 7 d’avant sans chevauchement', () => {
      expect(formaterBornes('LAST_7_DAYS', mardi)).toEqual({ fromDate: '2026-11-25', toDate: '2026-12-01' });
      const reference = calculerReference('LAST_7_DAYS', mardi);
      expect([reference.fromDate, reference.toDate]).toEqual(['2026-11-18', '2026-11-24']);
    });

    it('période précédente et N-1 sur demande', () => {
      expect(calculerReference('THIS_MONTH', mardi, 'PRECEDENTE').fromDate).toBe('2026-11-30');
      const n1 = calculerReference('THIS_MONTH', mardi, 'N1');
      expect([n1.fromDate, n1.toDate]).toEqual(['2025-12-01', '2025-12-01']);
    });
  });
});
