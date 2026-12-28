import { useState, type MouseEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { ApiError } from '../api/client';
import { deletePost, type Post } from '../api/posts';
import { useFlash } from '../flash/useFlash';
import { formatAbsolute, formatRelative } from '../lib/time';
import { Avatar } from './Avatar';
import { LikeButton } from './LikeButton';
import { PostEditor } from './PostEditor';
import styles from './PostCard.module.css';

const ALREADY_DELETED = 'この投稿は既に削除されています。';

type Props = {
  post: Post;
  /** list：タイムラインの 1 件（SC-03）。detail：投稿詳細（SC-04） */
  variant: 'list' | 'detail';
  /** 投稿が変わった（本文の編集・いいね）。変わった項目だけを渡す */
  onChange: (id: number, changes: Partial<Post>) => void;
  /** 削除した、または既に削除されていた */
  onRemove: (id: number) => void;
};

/**
 * 投稿カード（timeline.md F-05、post.md F-09・F-10・F-24、like.md F-14・F-15）。
 * 本文はテキストとして描画する（React がエスケープするため、HTML は実行されない）。
 */
export function PostCard({ post, variant, onChange, onRemove }: Props) {
  const navigate = useNavigate();
  const { flash } = useFlash();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const detail = variant === 'detail';
  const profilePath = `/users/${encodeURIComponent(post.author.username)}`;
  const postPath = `/posts/${post.id}`;

  /** 本文部分のクリックで投稿詳細へ移る（名前・ボタン・入力欄・文字の選択中は除く。画面設計 SC-03） */
  function handleCardClick(e: MouseEvent<HTMLElement>) {
    if (detail || editing) return;
    if ((e.target as HTMLElement).closest('a, button, textarea')) return;
    if (window.getSelection()?.toString()) return;
    void navigate(postPath);
  }

  /** 投稿詳細では画面を移らず、コメント欄へスクロールするだけにする（履歴を増やすと [← 戻る] で前の画面に戻れなくなる） */
  function scrollToComments(e: MouseEvent) {
    e.preventDefault();
    document.getElementById('comments')?.scrollIntoView();
  }

  async function handleDelete() {
    if (!window.confirm('この投稿を削除しますか？')) return;
    setDeleting(true);
    try {
      await deletePost(post.id);
      flash('投稿を削除しました');
      onRemove(post.id);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        flash(ALREADY_DELETED, 'error');
        onRemove(post.id);
        return;
      }
      // 失敗したら投稿は一覧に残す（post.md 8.）
      flash('削除できませんでした。', 'error');
      setDeleting(false);
    }
  }

  const userLink = (
    <Link to={profilePath} className={styles.userLink}>
      <span className={styles.name}>{post.author.displayName}</span>{' '}
      <span className={styles.handle}>@{post.author.username}</span>
    </Link>
  );

  // 名前のリンクと同じ行き先なので、キーボード操作の対象からは外す
  const avatarLink = (
    <Link to={profilePath} className={styles.avatarLink} tabIndex={-1} aria-hidden="true">
      <Avatar user={post.author} size={detail ? 48 : 40} />
    </Link>
  );

  const editedLabel = post.edited ? <span className={styles.edited}>（編集済み）</span> : null;

  const ownerButtons =
    post.mine && !editing ? (
      <span className={styles.ownerButtons}>
        <button type="button" className={styles.textButton} onClick={() => setEditing(true)}>
          編集
        </button>
        <button
          type="button"
          className={`${styles.textButton} ${styles.danger}`}
          disabled={deleting}
          onClick={handleDelete}
        >
          削除
        </button>
      </span>
    ) : null;

  const body = editing ? (
    <PostEditor
      post={post}
      onSaved={(saved) => {
        setEditing(false);
        onChange(post.id, { content: saved.content, edited: saved.edited });
        flash('投稿を更新しました');
      }}
      onCancel={() => setEditing(false)}
      onGone={() => {
        flash(ALREADY_DELETED, 'error');
        onRemove(post.id);
      }}
    />
  ) : (
    post.content && <p className={styles.body}>{post.content}</p>
  );

  const actions = (
    <div className={styles.actions}>
      <Link
        to={`${postPath}#comments`}
        className={styles.action}
        onClick={detail ? scrollToComments : undefined}
        aria-label={`コメント ${post.commentsCount} 件`}
      >
        <span aria-hidden="true">💬</span>
        <span aria-hidden="true">{post.commentsCount}</span>
      </Link>
      <LikeButton
        post={post}
        onChange={(state) => onChange(post.id, state)}
        onGone={() => onRemove(post.id)}
      />
    </div>
  );

  if (detail) {
    return (
      <article className={`${styles.post} ${styles.detail}`}>
        <div className={styles.head}>
          {avatarLink}
          {userLink}
          <span className={styles.spacer} />
          {ownerButtons}
        </div>
        {body}
        <div className={styles.absTime}>
          <time dateTime={post.createdAt}>{formatAbsolute(post.createdAt)}</time>
          {editedLabel}
        </div>
        {actions}
      </article>
    );
  }

  return (
    // クリックで詳細へ移る動きは補助で、キーボードでは日時のリンクから詳細へ移れる
    <article className={`${styles.post} ${styles.clickable}`} onClick={handleCardClick}>
      {avatarLink}
      <div className={styles.main}>
        <div className={styles.head}>
          {userLink}
          <span className={styles.time}>
            ・{' '}
            <Link to={postPath} className={styles.timeLink}>
              <time dateTime={post.createdAt}>{formatRelative(post.createdAt)}</time>
            </Link>
            {editedLabel}
          </span>
          <span className={styles.spacer} />
          {ownerButtons}
        </div>
        {body}
        {actions}
      </div>
    </article>
  );
}
