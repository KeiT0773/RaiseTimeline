import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { ApiError } from '../api/client';
import { fetchComments, type Comment } from '../api/comments';
import { CommentForm } from './CommentForm';
import { CommentItem } from './CommentItem';
import styles from './CommentSection.module.css';

type Props = {
  postId: number;
  /** コメントが増えた（1）・減った（-1） */
  onCountChange: (delta: 1 | -1) => void;
  /** コメント先の投稿が削除されていた */
  onPostGone: () => void;
};

/**
 * 投稿詳細のコメント欄（comment.md F-11〜F-13）。
 * 別の投稿を開いたら作り直されるよう、使う側で key に投稿 ID を付ける。
 */
export function CommentSection({ postId, onCountChange, onPostGone }: Props) {
  const { hash } = useLocation();
  const sectionRef = useRef<HTMLElement>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  // 増やすと読み込み直す
  const [reloadCount, setReloadCount] = useState(0);

  // 描画のたびに変わる関数を effect の依存に入れると、そのたびに読み込み直してしまうため、最新のものを持っておく
  const onPostGoneRef = useRef(onPostGone);
  useEffect(() => {
    onPostGoneRef.current = onPostGone;
  });

  useEffect(() => {
    let active = true;
    fetchComments(postId)
      .then((loaded) => {
        if (!active) return;
        // 読み込みを待つ間に自分が付けたコメントが、応答に含まれていなければ残す
        const ids = new Set(loaded.map((comment) => comment.id));
        setComments((prev) => [...loaded, ...prev.filter((comment) => !ids.has(comment.id))]);
        setStatus('ready');
      })
      .catch((err: unknown) => {
        if (!active) return;
        if (err instanceof ApiError && err.status === 404) onPostGoneRef.current();
        else setStatus('error');
      });
    return () => {
      active = false;
    };
  }, [postId, reloadCount]);

  // タイムラインの 💬 から来たとき（#comments）は、コメント欄までスクロールする（画面設計 SC-03）。
  // 読み込む前は画面が短く、目的の位置まで動けないことがあるため、読み込みが終わってから行う
  const loading = status === 'loading';
  useEffect(() => {
    if (!loading && hash === '#comments') sectionRef.current?.scrollIntoView();
  }, [loading, hash]);

  function reload() {
    setStatus('loading');
    setReloadCount((count) => count + 1);
  }

  return (
    <section ref={sectionRef} id="comments" className={styles.section} aria-label="コメント欄">
      <CommentForm
        postId={postId}
        onCreated={(comment) => {
          setComments((prev) => [...prev, comment]);
          onCountChange(1);
        }}
        onPostGone={onPostGone}
      />
      <h2 className={styles.title}>コメント</h2>
      {status === 'error' && (
        <div className={styles.message} role="alert">
          <p>コメントを読み込めませんでした。</p>
          <button type="button" className={styles.outline} onClick={reload}>
            再読み込み
          </button>
        </div>
      )}
      {loading && <p className={styles.message}>読み込み中…</p>}
      {status === 'ready' && comments.length === 0 && (
        <p className={styles.message}>まだコメントはありません</p>
      )}
      {comments.length > 0 && (
        <ul className={styles.list} aria-label="コメント一覧">
          {comments.map((comment) => (
            <CommentItem
              key={comment.id}
              comment={comment}
              onRemove={(id) => {
                setComments((prev) => prev.filter((c) => c.id !== id));
                onCountChange(-1);
              }}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
