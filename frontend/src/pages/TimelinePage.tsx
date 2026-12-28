import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { Link, useSearchParams } from 'react-router';
import { fetchTimeline, type Post, type Tab } from '../api/posts';
import { InfiniteScrollTrigger } from '../components/InfiniteScrollTrigger';
import { PostCard } from '../components/PostCard';
import { PostComposer } from '../components/PostComposer';
import { useNewPostCount } from '../hooks/useNewPostCount';
import { useHeaderSlot } from '../layout/headerSlot';
import styles from './TimelinePage.module.css';

type Status = 'loading' | 'ready' | 'error';

/** 新着の件数がこれを超えたら「20 件以上」と表示する（timeline.md F-25） */
const NEW_COUNT_DISPLAY_MAX = 20;
type MoreStatus = 'idle' | 'loading' | 'error';

/** OS で動きを減らす設定をしているか（そのときはスクロールをなめらかにしない） */
function prefersReducedMotion(): boolean {
  return (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/** なめらかなスクロールの終わり（scrollend）が来ないときに、待つのをやめるまでの時間 */
const SCROLL_TOP_TIMEOUT_MS = 1500;

/**
 * 画面の先頭まで戻り、戻りきったら done を呼ぶ。待つのをやめる関数を返す。
 * 動きを減らす設定のとき・すでに先頭のときは、すぐに戻って done を呼ぶ。
 */
function scrollToTop(done: () => void): () => void {
  if (prefersReducedMotion() || window.scrollY === 0) {
    window.scrollTo({ top: 0 });
    done();
    return () => {};
  }
  let waiting = true;
  const stop = () => {
    waiting = false;
    window.removeEventListener('scrollend', finish);
    window.clearTimeout(timer);
  };
  function finish() {
    if (!waiting) return;
    stop();
    done();
  }
  window.addEventListener('scrollend', finish);
  // scrollend に対応していないブラウザでも、一定時間で先へ進める
  const timer = window.setTimeout(finish, SCROLL_TOP_TIMEOUT_MS);
  window.scrollTo({ top: 0, behavior: 'smooth' });
  return stop;
}

/** すでに表示している投稿を除いて、後ろに足す */
function appendUnique(current: Post[], more: Post[]): Post[] {
  const ids = new Set(current.map((post) => post.id));
  return [...current, ...more.filter((post) => !ids.has(post.id))];
}

/**
 * タイムライン画面（SC-03。timeline.md F-05〜F-07, F-21, F-25、post.md F-08）。
 * 選択中のタブは URL のクエリ（/?tab=following）で持つ。
 */
export function TimelinePage() {
  const [searchParams] = useSearchParams();
  const headerSlot = useHeaderSlot();
  const tab: Tab = searchParams.get('tab') === 'following' ? 'following' : 'all';

  const [posts, setPosts] = useState<Post[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  // 一覧を最後に取得したときの先頭の位置。新着の件数はこれより新しいものを数える
  const [headCursor, setHeadCursor] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>('loading');
  const [moreStatus, setMoreStatus] = useState<MoreStatus>('idle');
  // 増やすと最新の 20 件を取り直す
  const [reloadCount, setReloadCount] = useState(0);
  // 新着のお知らせを [×] で消したときの件数。どの一覧（取り直しの回数）に対するものかを一緒に持つ
  const [dismissed, setDismissed] = useState({ version: 0, count: 0 });
  // 先頭へ戻っている途中か。途中で一覧を入れ替えるとページが縮み、末尾の無限スクロールが動いて画面が跳ねるため、
  // 戻りきってから取り直す。戻っている間は、お知らせと続きの読み込みを止める
  const [returningToTop, setReturningToTop] = useState(false);
  const stopScrollToTop = useRef<() => void>(() => {});
  useEffect(() => () => stopScrollToTop.current(), []);

  // タブが変わったら、前のタブの投稿を消す（描画中に state を合わせる。React の「props の変化に state を合わせる」書き方）
  const [shownTab, setShownTab] = useState(tab);
  if (shownTab !== tab) {
    setShownTab(tab);
    setPosts([]);
    setNextCursor(null);
    setHeadCursor(null);
    setStatus('loading');
    setMoreStatus('idle');
    setDismissed({ version: reloadCount, count: 0 });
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
        setHeadCursor(page.headCursor);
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

  const newCount = useNewPostCount({
    tab,
    after: headCursor,
    version: reloadCount,
    enabled: status === 'ready',
  });

  // [×] で消したときより件数が増えたら、もう一度出す（一覧を取り直したら消した記録は使わない）
  const dismissedCount = dismissed.version === reloadCount ? dismissed.count : 0;
  const showNotice = newCount > dismissedCount && !returningToTop;

  /** 画面の先頭に戻ってから、最新の 20 件を取り直す（新着のお知らせ・選択中のタブを押し直したとき） */
  const showLatest = useCallback(() => {
    stopScrollToTop.current();
    setReturningToTop(true);
    stopScrollToTop.current = scrollToTop(() => {
      // 途中で利用者がスクロールして止めた場合も、先頭に合わせてから取り直す
      window.scrollTo({ top: 0 });
      setReturningToTop(false);
      reload();
    });
  }, [reload]);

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
    showLatest();
  }

  const handleChange = useCallback((id: number, changes: Partial<Post>) => {
    setPosts((prev) => prev.map((post) => (post.id === id ? { ...post, ...changes } : post)));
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

      {/* 新着のお知らせ（timeline.md F-25）。共通ヘッダーのすぐ下（headerSlot.ts）に浮かべ、スクロールしても見えるようにする。
          枠は常に置き、中身が出たときに読み上げられるようにする */}
      {headerSlot &&
        createPortal(
          <div className={styles.noticeArea} role="status">
            {showNotice && (
              <div className={styles.notice}>
                <button type="button" className={styles.noticeButton} onClick={showLatest}>
                  ↑ 新しい投稿{' '}
                  {newCount > NEW_COUNT_DISPLAY_MAX
                    ? `${NEW_COUNT_DISPLAY_MAX} 件以上`
                    : `${newCount} 件`}
                  を表示
                </button>
                <button
                  type="button"
                  className={styles.noticeClose}
                  aria-label="お知らせを閉じる"
                  onClick={() => setDismissed({ version: reloadCount, count: newCount })}
                >
                  ×
                </button>
              </div>
            )}
          </div>,
          headerSlot,
        )}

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
            disabled={status !== 'ready' || moreStatus !== 'idle' || !nextCursor || returningToTop}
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
