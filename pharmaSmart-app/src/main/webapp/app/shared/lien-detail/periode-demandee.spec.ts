import { convertToParamMap } from '@angular/router';

import { dansUneSeuleAnnee, dansUnSeulMois, lirePeriodeDemandee, versNgbDate } from './periode-demandee';

describe('lirePeriodeDemandee', () => {
  const lire = (params: Record<string, string>) => lirePeriodeDemandee(convertToParamMap(params));

  it('lit du et au en heure locale, sans recul d’un jour', () => {
    const periode = lire({ du: '2026-11-01', au: '2026-11-30' })!;

    expect(versNgbDate(periode.du)).toEqual({ year: 2026, month: 11, day: 1 });
    expect(versNgbDate(periode.au)).toEqual({ year: 2026, month: 11, day: 30 });
  });

  it('ignore une période incomplète, mal formée, impossible ou à l’envers', () => {
    expect(lire({ du: '2026-11-01' })).toBeNull();
    expect(lire({ du: '01/11/2026', au: '2026-11-30' })).toBeNull();
    expect(lire({ du: '2026-02-01', au: '2026-02-31' })).toBeNull();
    expect(lire({ du: '2026-12-01', au: '2026-11-30' })).toBeNull();
  });

  it('accepte une période d’un seul jour', () => {
    expect(lire({ du: '2026-12-02', au: '2026-12-02' })).not.toBeNull();
  });

  it('dit si la période tient dans un mois ou une année', () => {
    const novembre = lire({ du: '2026-11-01', au: '2026-11-30' })!;
    const automne = lire({ du: '2026-09-01', au: '2026-11-30' })!;
    const aCheval = lire({ du: '2025-12-15', au: '2026-01-15' })!;

    expect(dansUnSeulMois(novembre)).toBe(true);
    expect(dansUnSeulMois(automne)).toBe(false);
    expect(dansUneSeuleAnnee(automne)).toBe(true);
    expect(dansUneSeuleAnnee(aCheval)).toBe(false);
  });
});
