import type { FieldError } from '../api/client';
import styles from './AuthForm.module.css';
import { errorId } from './fieldAria';

type Props = {
  /** 画面ごとの id の接頭辞（login / signup） */
  prefix: string;
  /** API の要求の項目名 */
  field: string;
  errors: FieldError[];
};

/** API の errors のうち、指定した項目のものを入力欄の下に表示する（API 設計書 2.4） */
export function FieldErrors({ prefix, field, errors }: Props) {
  const messages = errors.filter((e) => e.field === field);
  if (messages.length === 0) return null;
  return (
    <div id={errorId(prefix, field)}>
      {messages.map((e) => (
        <p key={e.message} className={styles.error}>
          {e.message}
        </p>
      ))}
    </div>
  );
}
