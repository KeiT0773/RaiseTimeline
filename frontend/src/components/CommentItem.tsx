import { useState } from 'react';
import { Link } from 'react-router';
import { ApiError } from '../api/client';
import { deleteComment, type Comment } from '../api/comments';
import { useFlash } from '../flash/useFlash';
import { formatRelative } from '../lib/time';
import { Avatar } from './Avatar';
import styles from './CommentSection.module.css';
// 名前・日時・本文・[削除] の見た目は投稿カードとそろえる
import postStyles from './PostCard.module.css';

type Props = {
  comment: Comment;
  /** 削除した、または既に削除されていた */
  onRemove: (id: number) => void;
};

/** コメント 1 件（comment.md F-12・F-13）。本文はテキストとして描画する（HTML は実行されない）。 */
export function CommentItem({ comment, onRemove }: Props) {
  const { flash } = useFlash();
  const [deleting, setDeleting] = useState(false);
  const { author } = comment;
  const profilePath = `/users/${encodeURIComponent(author.username)}`;

  async function handleDelete() {
    if (!window.confirm('このコメントを削除しますか？')) return;
    setDeleting(true);
    try {
      await deleteComment(comment.id);
      flash('コメントを削除しました');
      onRemove(comment.id);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        flash('このコメントは既に削除されています。', 'error');
        onRemove(comment.id);
        return;
      }
      // 失敗したらコメントは一覧に残す（comment.md 8.）
      flash('削除できませんでした。', 'error');
      setDeleting(false);
    }
  }

  return (
    <li className={styles.comment}>
      {/* 名前のリンクと同じ行き先なので、キーボード操作の対象からは外す */}
      <Link to={profilePath} className={postStyles.avatarLink} tabIndex={-1} aria-hidden="true">
        <Avatar user={author} size={32} />
      </Link>
      <div className={postStyles.main}>
        <div className={postStyles.head}>
          <Link to={profilePath} className={postStyles.userLink}>
            <span className={postStyles.name}>{author.displayName}</span>{' '}
            <span className={postStyles.handle}>@{author.username}</span>
          </Link>
          <span className={postStyles.time}>
            ・ <time dateTime={comment.createdAt}>{formatRelative(comment.createdAt)}</time>
          </span>
          <span className={postStyles.spacer} />
          {comment.mine && (
            <button
              type="button"
              className={`${postStyles.textButton} ${postStyles.danger}`}
              aria-label="コメントを削除"
              disabled={deleting}
              onClick={handleDelete}
            >
              削除
            </button>
          )}
        </div>
        <p className={postStyles.body}>{comment.content}</p>
      </div>
    </li>
  );
}
