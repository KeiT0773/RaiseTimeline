import type { FieldError } from '../api/client';

/** 項目のエラーを表示する要素の id */
export function errorId(prefix: string, field: string): string {
  return `${prefix}-${field}-error`;
}

/** 入力欄に付ける aria 属性。エラーがあれば aria-invalid と、エラー文言への aria-describedby を付ける */
export function fieldAria(prefix: string, field: string, errors: FieldError[]) {
  const invalid = errors.some((e) => e.field === field);
  return {
    'aria-invalid': invalid,
    'aria-describedby': invalid ? errorId(prefix, field) : undefined,
  };
}
