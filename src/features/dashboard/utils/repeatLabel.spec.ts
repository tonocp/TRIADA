import { i18n, setLocale } from '@/shared/i18n';
import { afterEach, describe, expect, it } from 'vitest';
import { repeatLabel } from './repeatLabel';

const label = (months: number) => repeatLabel(i18n.global.t, months);

describe('repeatLabel', () => {
  afterEach(() => setLocale('es'));

  it('names whole years in years and anything else in months', () => {
    expect(label(2)).toBe('Cada 2 meses');
    expect(label(4)).toBe('Cada 4 meses');
    expect(label(18)).toBe('Cada 18 meses');
    expect(label(12)).toBe('Cada año');
    expect(label(36)).toBe('Cada 3 años');
  });

  it('translates to English', () => {
    setLocale('en');
    expect(label(5)).toBe('Every 5 months');
    expect(label(12)).toBe('Every year');
    expect(label(24)).toBe('Every 2 years');
  });
});
