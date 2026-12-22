import { i18n, setLocale } from '@/shared/i18n';
import { afterEach, describe, expect, it } from 'vitest';
import { durationLabel, repeatLabel } from './repeatLabel';

const { t } = i18n.global;

describe('durationLabel', () => {
  afterEach(() => setLocale('es'));

  it('spells a number of months in years and months', () => {
    expect(durationLabel(t, 1)).toBe('1 mes');
    expect(durationLabel(t, 2)).toBe('2 meses');
    expect(durationLabel(t, 12)).toBe('1 año');
    expect(durationLabel(t, 13)).toBe('1 año y 1 mes');
    expect(durationLabel(t, 24)).toBe('2 años');
    expect(durationLabel(t, 29)).toBe('2 años y 5 meses');
  });

  it('translates to English', () => {
    setLocale('en');
    expect(durationLabel(t, 1)).toBe('1 month');
    expect(durationLabel(t, 14)).toBe('1 year and 2 months');
    expect(durationLabel(t, 36)).toBe('3 years');
  });
});

describe('repeatLabel', () => {
  afterEach(() => setLocale('es'));

  it('says how often a series repeats', () => {
    expect(repeatLabel(t, 1)).toBe('Cada mes');
    expect(repeatLabel(t, 12)).toBe('Cada año');
    expect(repeatLabel(t, 4)).toBe('Cada 4 meses');
    expect(repeatLabel(t, 18)).toBe('Cada 1 año y 6 meses');
    expect(repeatLabel(t, 36)).toBe('Cada 3 años');
  });

  it('translates to English', () => {
    setLocale('en');
    expect(repeatLabel(t, 1)).toBe('Every month');
    expect(repeatLabel(t, 12)).toBe('Every year');
    expect(repeatLabel(t, 5)).toBe('Every 5 months');
    expect(repeatLabel(t, 24)).toBe('Every 2 years');
  });
});
