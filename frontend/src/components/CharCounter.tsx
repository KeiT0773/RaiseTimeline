import styles from './CharCounter.module.css';

/** 残り文字数。上限を超えたら赤字にする（post.md F-08・F-24、comment.md F-11、profile.md F-18） */
export function CharCounter({ length, max }: { length: number; max: number }) {
  const remaining = max - length;
  return (
    <span className={`${styles.counter} ${remaining < 0 ? styles.over : ''}`}>
      残り {remaining}
    </span>
  );
}
