import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { ApiError } from '../api/client';
import { fetchPost, type Post } from '../api/posts';
import { CommentSection } from '../components/CommentSection';
import { PostCard } from '../components/PostCard';
import { useFlash } from '../flash/useFlash';
import styles from './PostDetailPage.module.css';

type Status = 'loading' | 'ready' | 'notFound' | 'error';

/**
 * 投稿詳細画面（SC-04。post.md F-09、comment.md F-11〜F-13）。
 */
export function PostDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { flash } = useFlash();
  const postId = Number(id);
  const validId = Number.isSafeInteger(postId) && postId > 0;

  const [post, setPost] = useState<Post | null>(null);
  const [status, setStatus] = useState<Status>('loading');
  // 増やすと読み込み直す
  const [reloadCount, setReloadCount] = useState(0);

  // 別の投稿を開いたら、前の投稿を消す（描画中に state を合わせる）
  // 数字に直す前の URL の値で比べる（数字でないときの NaN は、NaN 同士でも等しくならないため）
  const [shownId, setShownId] = useState(id);
  if (shownId !== id) {
    setShownId(id);
    setPost(null);
    setStatus('loading');
  }

  useEffect(() => {
    if (!validId) return;
    let active = true;
    fetchPost(postId)
      .then((found) => {
        if (!active) return;
        setPost(found);
        setStatus('ready');
      })
      .catch((err: unknown) => {
        if (active) setStatus(err instanceof ApiError && err.status === 404 ? 'notFound' : 'error');
      });
    return () => {
      active = false;
    };
  }, [postId, validId, reloadCount]);

  function reload() {
    setStatus('loading');
    setReloadCount((count) => count + 1);
  }

  /** コメントが増減したら、投稿のコメント数を合わせる */
  function handleCommentCountChange(delta: 1 | -1) {
    setPost((prev) => prev && { ...prev, commentsCount: Math.max(0, prev.commentsCount + delta) });
  }

  /** コメントしようとした投稿が削除されていた（comment.md 8.） */
  function handlePostGone() {
    flash('この投稿は削除されました。', 'error');
    void navigate('/', { replace: true });
  }

  /** 直前の画面へ戻る。この画面を直接開いた（アプリ内の直前の画面が無い）ときはタイムラインへ（画面設計 SC-04） */
  function handleBack() {
    if (location.key !== 'default') void navigate(-1);
    else void navigate('/');
  }

  return (
    <>
      <div className={styles.backBar}>
        <button type="button" className={styles.back} onClick={handleBack}>
          ← 戻る
        </button>
      </div>
      {validId && status === 'loading' && <p className={styles.message}>読み込み中…</p>}
      {(!validId || status === 'notFound') && (
        <p className={styles.message}>この投稿は存在しないか、削除されました</p>
      )}
      {status === 'error' && (
        <div className={styles.message} role="alert">
          <p>投稿を読み込めませんでした。</p>
          <button type="button" className={styles.outline} onClick={reload}>
            再読み込み
          </button>
        </div>
      )}
      {status === 'ready' && post && (
        <>
          <PostCard
            post={post}
            variant="detail"
            onChange={(changedId, changes) =>
              setPost((prev) => (prev?.id === changedId ? { ...prev, ...changes } : prev))
            }
            // 削除したらタイムラインへ移る（post.md F-10）
            onRemove={() => void navigate('/', { replace: true })}
          />
          <CommentSection
            key={post.id}
            postId={post.id}
            onCountChange={handleCommentCountChange}
            onPostGone={handlePostGone}
          />
        </>
      )}
    </>
  );
}
