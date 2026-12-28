import { useState } from 'react';
import { ApiError } from '../api/client';
import { setFollow, type FollowState } from '../api/follows';
import { useFlash } from '../flash/useFlash';
import styles from './FollowButton.module.css';

type Props = {
  user: { username: string } & FollowState;
  /** フォローの状態が変わった。押した時点・応答が届いたとき・失敗して元に戻すときに呼ぶ */
  onChange: (state: FollowState) => void;
};

/**
 * フォローボタン（follow.md F-19）。自分自身には表示しない（使う側で出し分ける）。
 * 押した時点でボタンとフォロワー数を先に変え、失敗したら元に戻す。
 */
export function FollowButton({ user, onChange }: Props) {
  const { flash } = useFlash();
  const [pending, setPending] = useState(false);
  const following = user.followedByMe;

  async function handleClick() {
    const before = { followersCount: user.followersCount, followedByMe: following };
    setPending(true);
    onChange({
      followersCount: before.followersCount + (following ? -1 : 1),
      followedByMe: !following,
    });
    try {
      onChange(await setFollow(user.username, !following));
    } catch (err) {
      onChange(before);
      flash(
        err instanceof ApiError && err.status === 404
          ? 'このユーザーは存在しません。'
          : 'フォローできませんでした。',
        'error',
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <button
      type="button"
      className={`${styles.button} ${following ? styles.following : styles.follow}`}
      // マウスを乗せたときだけ変わる表示は読み上げず、今の状態を伝える
      aria-label={following ? 'フォロー中' : 'フォローする'}
      disabled={pending}
      onClick={handleClick}
    >
      {following ? (
        <>
          <span className={styles.whenNormal}>フォロー中</span>
          <span className={styles.whenHover}>フォロー解除</span>
        </>
      ) : (
        'フォローする'
      )}
    </button>
  );
}
