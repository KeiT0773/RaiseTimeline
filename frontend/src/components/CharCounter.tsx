import { POST_MAX_LENGTH } from '../lib/text';
import styles from './CharCounter.module.css';

/** 残り文字数（280 → 0）。上限を超えたら赤字にする（post.md F-08・F-24） */
export function CharCounter({ length }: { length: number }) {
  const remaining = POST_MAX_LENGTH - length;
  return (
    <span className={`${styles.counter} ${remaining < 0 ? styles.over : ''}`}>
      残り {remaining}
    </span>
  );
}
