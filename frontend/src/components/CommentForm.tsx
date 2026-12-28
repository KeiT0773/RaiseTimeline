import { useState, type FormEvent } from 'react';
import { ApiError } from '../api/client';
import { createComment, type Comment } from '../api/comments';
import { COMMENT_MAX_LENGTH, countChars } from '../lib/text';
import { CharCounter } from './CharCounter';
import styles from './PostForm.module.css';

type Props = {
  postId: number;
  onCreated: (comment: Comment) => void;
  /** コメント先の投稿が削除されていた */
  onPostGone: () => void;
};

/** コメントフォーム（comment.md F-11）。 */
export function CommentForm({ postId, onCreated, onPostGone }: Props) {
  const [content, setContent] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  const length = countChars(content);
  const canSubmit = length > 0 && length <= COMMENT_MAX_LENGTH && !submitting;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setErrors([]);
    try {
      const comment = await createComment(postId, content);
      setContent('');
      onCreated(comment);
    } catch (err) {
      const apiError = err instanceof ApiError ? err : null;
      if (apiError?.status === 404) {
        onPostGone();
        return;
      }
      // 失敗しても入力した本文は消さない（comment.md 8.）
      setErrors(
        apiError && apiError.errors.length > 0
          ? apiError.errors.map((error) => error.message)
          : ['コメントできませんでした。'],
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className={styles.composer} noValidate onSubmit={handleSubmit}>
      <textarea
        className={styles.textarea}
        aria-label="コメント"
        placeholder="コメントを入力"
        value={content}
        // 送信中に書き足した文字が、成功したときに消えないようにする
        readOnly={submitting}
        onChange={(e) => setContent(e.target.value)}
      />
      <div className={styles.bar}>
        <span className={styles.spacer} />
        <CharCounter length={length} max={COMMENT_MAX_LENGTH} />
        <button type="submit" className={styles.primary} disabled={!canSubmit}>
          コメント
        </button>
      </div>
      {errors.map((message) => (
        <p key={message} className={styles.error} role="alert">
          {message}
        </p>
      ))}
    </form>
  );
}
