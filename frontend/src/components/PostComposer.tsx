import { useState, type FormEvent } from 'react';
import { ApiError } from '../api/client';
import { createPost, type Post } from '../api/posts';
import { useFlash } from '../flash/useFlash';
import { countChars, POST_MAX_LENGTH } from '../lib/text';
import { CharCounter } from './CharCounter';
import styles from './PostForm.module.css';

const SEND_FAILED = '投稿できませんでした。時間をおいてもう一度お試しください。';

/**
 * 投稿フォーム（post.md F-08）。タイムライン（SC-03）の上部に置く。
 * 画像添付（F-17）はまだ作っていないため、本文だけを送る。
 */
export function PostComposer({ onPosted }: { onPosted: (post: Post) => void }) {
  const { flash } = useFlash();
  const [content, setContent] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  const length = countChars(content);
  const canSubmit = length > 0 && length <= POST_MAX_LENGTH && !submitting;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setErrors([]);
    try {
      const post = await createPost(content);
      setContent('');
      onPosted(post);
      flash('投稿しました');
    } catch (err) {
      // 失敗しても入力した本文は消さない（post.md 8.）
      const apiError = err instanceof ApiError ? err : null;
      setErrors(
        apiError && apiError.errors.length > 0
          ? apiError.errors.map((error) => error.message)
          : [SEND_FAILED],
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className={styles.composer} noValidate onSubmit={handleSubmit}>
      <textarea
        className={styles.textarea}
        aria-label="投稿の本文"
        placeholder="いまどうしてる？"
        value={content}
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
        <button type="submit" className={styles.primary} disabled={!canSubmit}>
          投稿
        </button>
      </div>
    </form>
  );
}
