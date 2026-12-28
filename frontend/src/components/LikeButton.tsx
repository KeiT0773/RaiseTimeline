import { useState } from 'react';
import { ApiError } from '../api/client';
import { setLike, type LikeState } from '../api/likes';
import type { Post } from '../api/posts';
import { useFlash } from '../flash/useFlash';
import styles from './PostCard.module.css';

type Props = {
  post: Post;
  /** サーバーがいいねを受け付けた。最新の状態を渡す */
  onChange: (state: LikeState) => void;
  /** 投稿が既に削除されていた */
  onGone: () => void;
};

/** いいねボタン（like.md F-14・F-15）。押した時点で表示を先に変え、失敗したら元に戻す。 */
export function LikeButton({ post, onChange, onGone }: Props) {
  const { flash } = useFlash();
  // 応答を待っている間だけ、押した後の状態（付ける：true、外す：false）を入れて先に表示する。
  // 待つ間に一覧が取り直されて post に反映済みになっても、件数を二重に増減しないよう、post と違うときだけ足し引きする
  const [target, setTarget] = useState<boolean | null>(null);

  const liked = target ?? post.likedByMe;
  const count = liked === post.likedByMe ? post.likesCount : post.likesCount + (liked ? 1 : -1);

  async function handleClick() {
    const next = !post.likedByMe;
    setTarget(next);
    try {
      onChange(await setLike(post.id, next));
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        flash('この投稿は削除されました。', 'error');
        onGone();
        return;
      }
      flash('いいねできませんでした。', 'error');
    } finally {
      setTarget(null);
    }
  }

  return (
    <button
      type="button"
      className={`${styles.action} ${styles.likeButton} ${liked ? styles.liked : ''}`}
      aria-pressed={liked}
      aria-label={`${liked ? 'いいねを取り消す' : 'いいね'}（${count} 件）`}
      disabled={target !== null}
      onClick={handleClick}
    >
      <span aria-hidden="true">{liked ? '♥' : '♡'}</span>
      <span aria-hidden="true">{count}</span>
    </button>
  );
}
