import type { ReactNode } from 'react';
import type { PostListState } from '../hooks/usePostList';
import { InfiniteScrollTrigger } from './InfiniteScrollTrigger';
import { PostCard } from './PostCard';
import styles from './PostList.module.css';

type Props = {
  list: PostListState;
  /** 投稿が 0 件のときの表示 */
  empty: ReactNode;
  /** 最初の読み込みに失敗したときの文言 */
  errorMessage: string;
  /** true の間は続きを読み込まない */
  paused?: boolean;
  /** 投稿を一覧から消したときに、追加で行うこと */
  onRemoved?: () => void;
};

/** 投稿の一覧（無限スクロール。timeline.md F-06）。読み込みは usePostList が行う。 */
export function PostList({ list, empty, errorMessage, paused = false, onRemoved }: Props) {
  const { posts, status, moreStatus, hasMore, reload, loadMore, change, remove } = list;

  if (posts.length === 0) {
    if (status === 'error') {
      return (
        <div className={styles.message} role="alert">
          <p>{errorMessage}</p>
          <button type="button" className={styles.outline} onClick={reload}>
            再読み込み
          </button>
        </div>
      );
    }
    if (status === 'loading') return <p className={styles.message}>読み込み中…</p>;
    return <div className={styles.message}>{empty}</div>;
  }

  return (
    <>
      {posts.map((post) => (
        <PostCard
          key={post.id}
          post={post}
          variant="list"
          onChange={change}
          onRemove={(id) => {
            remove(id);
            onRemoved?.();
          }}
        />
      ))}
      <InfiniteScrollTrigger
        onReach={() => void loadMore()}
        disabled={status !== 'ready' || moreStatus !== 'idle' || !hasMore || paused}
      />
      {moreStatus === 'loading' && <p className={styles.more}>読み込み中…</p>}
      {moreStatus === 'error' && (
        <div className={styles.more} role="alert">
          <p>読み込めませんでした。</p>
          <button type="button" className={styles.outline} onClick={() => void loadMore()}>
            再試行
          </button>
        </div>
      )}
    </>
  );
}
