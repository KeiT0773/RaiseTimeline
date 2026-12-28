import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { ApiError } from '../api/client';
import { updatePost, type Post } from '../api/posts';
import { countChars, POST_MAX_LENGTH } from '../lib/text';
import { CharCounter } from './CharCounter';
import styles from './PostForm.module.css';

const SAVE_FAILED = '保存できませんでした。時間をおいてもう一度お試しください。';

type Props = {
  post: Post;
  /** 保存に成功した */
  onSaved: (post: Post) => void;
  /** 編集をやめた（[キャンセル]・Esc） */
  onCancel: () => void;
  /** 投稿が既に削除されていた */
  onGone: () => void;
};

/**
 * 投稿の本文をその場で編集する入力欄（post.md F-24）。
 * 画像の無い投稿は本文を空にできない（画像添付はまだ無いため、常に必須）。
 */
export function PostEditor({ post, onSaved, onCancel, onGone }: Props) {
  const [content, setContent] = useState(post.content);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  const length = countChars(content);
  const changed = content.trim() !== post.content;
  const canSave = length > 0 && length <= POST_MAX_LENGTH && changed && !saving;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!canSave) return;
    setSaving(true);
    setErrors([]);
    try {
      onSaved(await updatePost(post.id, content));
    } catch (err) {
      const apiError = err instanceof ApiError ? err : null;
      if (apiError?.status === 404) {
        onGone();
        return;
      }
      // 失敗しても入力した本文は消さない（post.md 8.）
      setErrors(
        apiError && apiError.errors.length > 0
          ? apiError.errors.map((error) => error.message)
          : [SAVE_FAILED],
      );
      setSaving(false);
    }
  }

  function handleKeyDown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      onCancel();
    }
  }

  return (
    <form
      className={styles.editor}
      noValidate
      onSubmit={handleSubmit}
      onKeyDown={handleKeyDown}
      // 編集中のクリックで投稿詳細へ移らないようにする
      onClick={(e) => e.stopPropagation()}
    >
      <textarea
        className={`${styles.textarea} ${styles.bordered}`}
        aria-label="投稿の本文を編集"
        value={content}
        // [編集] を押した直後に出す入力欄なので、すぐ書き始められるようにする
        autoFocus
        onFocus={(e) => {
          // カーソルを本文の末尾に置く
          const end = e.currentTarget.value.length;
          e.currentTarget.setSelectionRange(end, end);
        }}
        onChange={(e) => setContent(e.target.value)}
      />
      {errors.map((message) => (
        <p key={message} className={styles.error} role="alert">
          {message}
        </p>
      ))}
      <div className={styles.bar}>
        <span className={styles.spacer} />
        <CharCounter length={length} max={POST_MAX_LENGTH} />
        <button type="button" className={styles.outline} onClick={onCancel}>
          キャンセル
        </button>
        <button type="submit" className={styles.primary} disabled={!canSave}>
          保存
        </button>
      </div>
    </form>
  );
}
