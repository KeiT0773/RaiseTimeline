import { describe, expect, it } from 'vitest';
import { formatAbsolute, formatRelative } from './time';

const NOW = new Date('2026-12-12T03:00:00Z');

describe('formatRelative', () => {
  it.each([
    ['2026-12-12T02:59:30Z', 'たった今'],
    ['2026-12-12T02:57:00Z', '3分前'],
    ['2026-12-12T01:00:00Z', '2時間前'],
    // 1 日以上前は日本時間の日付（UTC の 12/10 20:00 は日本時間の 12/11 05:00）
    ['2026-12-10T20:00:00Z', '2026/12/11'],
  ])('%s は「%s」', (iso, expected) => {
    expect(formatRelative(iso, NOW)).toBe(expected);
  });
});

describe('formatAbsolute', () => {
  it('日本時間の YYYY/MM/DD HH:mm にする', () => {
    expect(formatAbsolute('2026-11-14T15:05:00Z')).toBe('2026/11/15 00:05');
  });
});
