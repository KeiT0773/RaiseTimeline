import styles from './Avatar.module.css';

type Props = {
  user: { id: number; displayName: string };
  /** 直径（px）。場所ごとの大きさは profile.md 3. */
  size: number;
};

/**
 * アイコン（丸）。画像のアイコン（F-18）はまだ無いため、表示名の頭文字を出す（要件定義書 決定事項 No.15）。
 * 色はユーザーごとに決まる（mock/app.js の avatarColor と同じ計算）。
 */
export function Avatar({ user, size }: Props) {
  const initial = Array.from(user.displayName.trim())[0] ?? '?';
  return (
    <span
      className={styles.avatar}
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.45),
        background: `hsl(${(user.id * 137) % 360}, 55%, 45%)`,
      }}
    >
      {initial.toUpperCase()}
    </span>
  );
}
