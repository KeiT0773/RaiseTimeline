import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { fetchTimeline, type Post, type Tab } from '../api/posts';
import { InfiniteScrollTrigger } from '../components/InfiniteScrollTrigger';
import { PostCard } from '../components/PostCard';
import { PostComposer } from '../components/PostComposer';
import styles from './TimelinePage.module.css';

type Status = 'loading' | 'ready' | 'error';
type MoreStatus = 'idle' | 'loading' | 'error';

/** すでに表示している投稿を除いて、後ろに足す */
function appendUnique(current: Post[], more: Post[]): Post[] {
  const ids = new Set(current.map((post) => post.id));
  return [...current, ...more.filter((post) => !ids.has(post.id))];
}

/**
 * タイムライン画面（SC-03。timeline.md F-05〜F-07, F-21、post.md F-08）。
 * 選択中のタブは URL のクエリ（/?tab=following）で持つ。
 */
export function TimelinePage() {
  const [searchParams] = useSearchParams();
  const tab: Tab = searchParams.get('tab') === 'following' ? 'following' : 'all';

  const [posts, setPosts] = useState<Post[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>('loading');
  const [moreStatus, setMoreStatus] = useState<MoreStatus>('idle');
  // 増やすと最新の 20 件を取り直す
  const [reloadCount, setReloadCount] = useState(0);

  // タブが変わったら、前のタブの投稿を消す（描画中に state を合わせる。React の「props の変化に state を合わせる」書き方）
  const [shownTab, setShownTab] = useState(tab);
  if (shownTab !== tab) {
    setShownTab(tab);
    setPosts([]);
    setNextCursor(null);
    setStatus('loading');
    setMoreStatus('idle');
  }

  // タブを切り替えたり取り直したりしたときに、古い要求の応答を捨てるための番号
  const generation = useRef(0);

  // 最新の 20 件を読み込む（開いたとき・タブを切り替えたとき・取り直すとき）
  useEffect(() => {
    const current = ++generation.current;
    fetchTimeline(tab)
      .then((page) => {
        if (current !== generation.current) return;
        setPosts(page.posts);
        setNextCursor(page.nextCursor);
        setStatus('ready');
      })
      .catch(() => {
        if (current === generation.current) setStatus('error');
      });
  }, [tab, reloadCount]);

  /** 最新の 20 件を取り直す */
  const reload = useCallback(() => {
    setStatus('loading');
    setMoreStatus('idle');
    setReloadCount((count) => count + 1);
  }, []);

  /** 続きの 20 件を下に足す（F-06） */
  const loadMore = useCallback(async () => {
    if (!nextCursor) return;
    const current = generation.current;
    setMoreStatus('loading');
    try {
      const page = await fetchTimeline(tab, nextCursor);
      if (current !== generation.current) return;
      setPosts((prev) => appendUnique(prev, page.posts));
      setNextCursor(page.nextCursor);
      setMoreStatus('idle');
    } catch {
      // 失敗したら [再試行] を押すまで読み込み直さない（timeline.md F-06）
      if (current === generation.current) setMoreStatus('error');
    }
  }, [tab, nextCursor]);

  /** 選択中のタブを押し直したら、最新を取り直して画面の先頭に戻る（timeline.md F-21） */
  function handleTabClick(e: MouseEvent, target: Tab) {
    if (target !== tab) return;
    e.preventDefault();
    window.scrollTo({ top: 0 });
    reload();
  }

  const handleChange = useCallback((updated: Post) => {
    setPosts((prev) => prev.map((post) => (post.id === updated.id ? updated : post)));
  }, []);

  const handleRemove = useCallback((id: number) => {
    setPosts((prev) => prev.filter((post) => post.id !== id));
  }, []);

  return (
    <>
      <nav className={styles.tabs} aria-label="タイムラインの切り替え">
        <Link
          to="/"
          className={`${styles.tab} ${tab === 'all' ? styles.active : ''}`}
          aria-current={tab === 'all' ? 'page' : undefined}
          onClick={(e) => handleTabClick(e, 'all')}
        >
          すべて
        </Link>
        <Link
          to="/?tab=following"
          className={`${styles.tab} ${tab === 'following' ? styles.active : ''}`}
          aria-current={tab === 'following' ? 'page' : undefined}
          onClick={(e) => handleTabClick(e, 'following')}
        >
          フォロー中
        </Link>
      </nav>

      {/* 投稿後は現在のタブの先頭に自分の投稿を出す（timeline.md F-21） */}
      <PostComposer onPosted={(post) => setPosts((prev) => [post, ...prev])} />

      {status === 'error' && posts.length === 0 ? (
        <div className={styles.message} role="alert">
          <p>タイムラインを読み込めませんでした。</p>
          <button type="button" className={styles.outline} onClick={reload}>
            再読み込み
          </button>
        </div>
      ) : status === 'loading' && posts.length === 0 ? (
        <p className={styles.message}>読み込み中…</p>
      ) : posts.length === 0 ? (
        <EmptyMessage tab={tab} />
      ) : (
        <>
          {posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              variant="list"
              onChange={handleChange}
              onRemove={handleRemove}
            />
          ))}
          <InfiniteScrollTrigger
            onReach={() => void loadMore()}
            disabled={status !== 'ready' || moreStatus !== 'idle' || !nextCursor}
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
      )}
    </>
  );
}

function EmptyMessage({ tab }: { tab: Tab }) {
  if (tab === 'following') {
    return (
      <div className={styles.message}>
        <p>フォロー中のユーザーの投稿はまだありません。</p>
        <Link to="/search" className={styles.outline}>
          ユーザーを探す
        </Link>
      </div>
    );
  }
  return <p className={styles.message}>まだ投稿がありません</p>;
}
