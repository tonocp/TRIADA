import { describe, expect, it } from 'vitest';
import {
  canRepeatEvery,
  isRepeatInterval,
  isSameCadence,
  occurrenceAt,
  occursIn,
} from './Recurrence';

const start = { year: 2026, month: 11 };

describe('isRepeatInterval', () => {
  it('accepts any whole number of months above one, with no upper limit', () => {
    expect([2, 4, 7, 18, 120, 1_000].every(isRepeatInterval)).toBe(true);
  });

  it('rejects monthly, zero, negative, fractional and non-numeric values', () => {
    expect([1, 0, -6, 2.5, Number.NaN, '3', null, undefined].some(isRepeatInterval)).toBe(false);
  });
});

describe('canRepeatEvery', () => {
  it('lets a new expense repeat every whole number of months, with no upper limit', () => {
    expect([1, 2, 7, 12, 13, 24, 120].every(canRepeatEvery)).toBe(true);
  });

  it('refuses empty, fractional and negative intervals', () => {
    expect([0, -1, 2.5, Number.NaN].some(canRepeatEvery)).toBe(false);
  });
});

describe('occursIn', () => {
  it('repeats every given number of months across years', () => {
    const halfYearly = { start, intervalMonths: 6 };
    expect(occursIn(halfYearly, start)).toBe(true);
    expect(occursIn(halfYearly, { year: 2027, month: 5 })).toBe(true);
    expect(occursIn(halfYearly, { year: 2027, month: 6 })).toBe(false);
    expect(occursIn({ start, intervalMonths: 24 }, { year: 2027, month: 11 })).toBe(false);
    expect(occursIn({ start, intervalMonths: 24 }, { year: 2028, month: 11 })).toBe(true);
  });

  it('never happens before it starts', () => {
    expect(occursIn({ start, intervalMonths: 12 }, { year: 2025, month: 11 })).toBe(false);
  });
});

describe('occurrenceAt', () => {
  it('lists the same months that occursIn accepts', () => {
    const halfYearly = { start, intervalMonths: 6 };
    const periods = [0, 1, 2, 3].map((index) => occurrenceAt(halfYearly, index));
    expect(periods).toEqual([
      start,
      { year: 2027, month: 5 },
      { year: 2027, month: 11 },
      { year: 2028, month: 5 },
    ]);
    expect(periods.every((period) => occursIn(halfYearly, period))).toBe(true);
  });
});

describe('isSameCadence', () => {
  it('needs the same interval and payments in the same months', () => {
    const yearly = { start, intervalMonths: 12 };
    expect(isSameCadence(yearly, { ...yearly, start: { year: 2028, month: 11 } })).toBe(true);
    expect(isSameCadence(yearly, { ...yearly, start: { year: 2028, month: 6 } })).toBe(false);
    expect(isSameCadence(yearly, { ...yearly, intervalMonths: 1 })).toBe(false);
  });
});
