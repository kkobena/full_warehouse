import { signal } from '@angular/core';
import { NgbDateStruct } from '@ng-bootstrap/ng-bootstrap';
import { AppPillOption } from 'app/shared/ui';
import { NGB_DATE_TO_ISO } from 'app/shared/util/warehouse-util';
import { derniersJours, resolvePeriod } from 'app/features/dashboard/models/period';
import { DateRange } from 'app/features/dashboard/models/dashboard.model';

/**
 * Raccourci de période : label affiché + ses bornes, calculées par la règle commune (`period.ts`). « 7 j » couvre
 * 7 jours (J−6 → J) et « Hier » la seule journée d'hier — ils couvraient 8 et 2 jours.
 */
export interface PeriodShortcut {
  label: string;
  key: string;
  bornes: (today: Date) => DateRange;
}

export const DEFAULT_PERIOD_SHORTCUTS: PeriodShortcut[] = [
  { label: "Aujourd'hui", key: 'today', bornes: today => resolvePeriod('TODAY', today) },
  { label: 'Hier', key: 'yesterday', bornes: today => resolvePeriod('YESTERDAY', today) },
  { label: '7 j', key: '7d', bornes: today => resolvePeriod('LAST_7_DAYS', today) },
  { label: 'Ce mois', key: 'month', bornes: today => resolvePeriod('THIS_MONTH', today) },
  { label: '3 mois', key: '3m', bornes: today => derniersJours(90, today) },
  { label: '1 an', key: '1y', bornes: today => derniersJours(365, today) },
];

/**
 * État + logique du filtre "période" (raccourcis en pills + dates Du/Au) — partagé par les
 * onglets produit (ventes, achats, mouvements) pour éviter de dupliquer PERIOD_SHORTCUTS,
 * applyShortcut, onFromDateChange/onToDateChange et le calcul ISO des dates dans chacun.
 *
 * @example
 * protected readonly periodFilter = createPeriodDateFilter({ defaultKey: 'today', onChange: () => this.load() });
 *
 * Template :
 * ```html
 * <app-pill-selector [items]="periodFilter.periodItems" [ngModel]="periodFilter.activePeriod()"
 *                     (selectionChange)="periodFilter.applyShortcut($event)" />
 * <pharma-date-picker [(ngModel)]="periodFilter.fromDate" [maxDate]="periodFilter.toDate"
 *                      (selectionChange)="periodFilter.onFromDateChange($event)" />
 * <pharma-date-picker [(ngModel)]="periodFilter.toDate" [minDate]="periodFilter.fromDate"
 *                      (selectionChange)="periodFilter.onToDateChange($event)" />
 * ```
 * Puis dans `buildParam()` : `...this.periodFilter.dateParams()`.
 */
export function createPeriodDateFilter(options: { shortcuts?: PeriodShortcut[]; defaultKey: string; onChange: () => void }) {
  const shortcuts = options.shortcuts ?? DEFAULT_PERIOD_SHORTCUTS;
  const periodItems: AppPillOption[] = shortcuts.map(s => ({ label: s.label, value: s.key }));

  const toStruct = (date: Date): NgbDateStruct => ({
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
  });

  const isoToStruct = (iso: string): NgbDateStruct => {
    const [year, month, day] = iso.split('-').map(Number);
    return { year, month, day };
  };

  const initial = shortcuts.find(s => s.key === options.defaultKey)?.bornes(new Date());

  const filter = {
    periodItems,
    activePeriod: signal<string>(options.defaultKey),
    fromDate: initial ? isoToStruct(initial.start) : toStruct(new Date()),
    toDate: initial ? isoToStruct(initial.end) : toStruct(new Date()),
    fromDateStr: '',
    toDateStr: '',

    applyShortcut(key: unknown): void {
      const shortcut = shortcuts.find(s => s.key === key);
      if (!shortcut) {
        return;
      }
      const { start, end } = shortcut.bornes(new Date());
      filter.fromDate = isoToStruct(start);
      filter.toDate = isoToStruct(end);
      filter.fromDateStr = '';
      filter.toDateStr = '';
      filter.activePeriod.set(shortcut.key);
      options.onChange();
    },

    onFromDateChange(date: NgbDateStruct | null): void {
      filter.fromDateStr = NGB_DATE_TO_ISO(date) ?? '';
      filter.activePeriod.set('');
    },

    onToDateChange(date: NgbDateStruct | null): void {
      filter.toDateStr = NGB_DATE_TO_ISO(date) ?? '';
      filter.activePeriod.set('');
      options.onChange();
    },

    /** `fromDate`/`toDate` ISO, prêts à être étalés dans le param de requête. */
    dateParams(): { fromDate: string | null; toDate: string | null } {
      return {
        fromDate: filter.fromDateStr || NGB_DATE_TO_ISO(filter.fromDate),
        toDate: filter.toDateStr || NGB_DATE_TO_ISO(filter.toDate),
      };
    },
  };

  return filter;
}

export type PeriodDateFilter = ReturnType<typeof createPeriodDateFilter>;
