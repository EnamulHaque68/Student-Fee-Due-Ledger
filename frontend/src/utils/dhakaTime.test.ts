import { describe, expect, it } from 'vitest';
import { formatDhakaDateTime, getTodayDhakaDate } from './dhakaTime';
import { isValidDiscountPercent, isWholePositiveTaka } from '../validation/common';

describe('dhakaTime & common validation', () => {
  it('converts UTC timestamp to Asia/Dhaka (UTC+6) date regardless of host TZ', () => {
    const utcTimestamp = new Date('2026-12-10T18:30:00Z');
    expect(getTodayDhakaDate(utcTimestamp)).toBe('2026-12-11');
    expect(formatDhakaDateTime(utcTimestamp)).toContain('11 Dec 2026');
  });

  it('validates whole positive Taka and discount percent precision', () => {
    expect(isWholePositiveTaka(500)).toBe(true);
    expect(isWholePositiveTaka(0)).toBe(false);
    expect(isWholePositiveTaka(10.5)).toBe(false);

    expect(isValidDiscountPercent(15.25)).toBe(true);
    expect(isValidDiscountPercent(100)).toBe(true);
    expect(isValidDiscountPercent(15.125)).toBe(false);
    expect(isValidDiscountPercent(-1)).toBe(false);
  });
});
