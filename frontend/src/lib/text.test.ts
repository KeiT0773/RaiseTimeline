import { describe, expect, it } from 'vitest';
import { countChars } from './text';

describe('countChars', () => {
  it('前後の空白を除いて数え、途中の改行・空白は数える', () => {
    expect(countChars('  あ い\nう  ')).toBe(5);
  });

  it('絵文字も 1 文字として数える', () => {
    expect(countChars('😀😀')).toBe(2);
  });
});
