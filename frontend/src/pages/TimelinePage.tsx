import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { Link, useSearchParams } from 'react-router';
import { fetchTimeline, type Tab } from '../api/posts';
import { PostComposer } from '../components/PostComposer';
import { PostList } from '../components/PostList';
import listStyles from '../components/PostList.module.css';
import { useNewPostCount } from '../hooks/useNewPostCount';
import { usePostList } from '../hooks/usePostList';
import { useHeaderSlot } from '../layout/headerSlot';
import styles from './TimelinePage.module.css';

/** 新着の件数がこれを超えたら「20 件以上」と表示する（timeline.md F-25） */
const NEW_COUNT_DISPLAY_MAX = 20;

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

/**
 * タイムライン画面（SC-03。timeline.md F-05〜F-07, F-21, F-25、post.md F-08）。
 * 選択中のタブは URL のクエリ（/?tab=following）で持つ。
 */
export function TimelinePage() {
  const [searchParams] = useSearchParams();
  const headerSlot = useHeaderSlot();
  const tab: Tab = searchParams.get('tab') === 'following' ? 'following' : 'all';

  const list = usePostList(useCallback((before?: string) => fetchTimeline(tab, before), [tab]));
  const { reload } = list;
  // 新着のお知らせを [×] で消したときの件数。どの一覧（読み込んだ回数）に対するものかを一緒に持つ
  const [dismissed, setDismissed] = useState({ version: 0, count: 0 });
  // 先頭へ戻っている途中か。途中で一覧を入れ替えるとページが縮み、末尾の無限スクロールが動いて画面が跳ねるため、
  // 戻りきってから取り直す。戻っている間は、お知らせと続きの読み込みを止める
  const [returningToTop, setReturningToTop] = useState(false);
  const stopScrollToTop = useRef<() => void>(() => {});
  useEffect(() => () => stopScrollToTop.current(), []);

  const newCount = useNewPostCount({
    tab,
    after: list.headCursor,
    version: list.version,
    enabled: list.status === 'ready',
  });

  // [×] で消したときより件数が増えたら、もう一度出す（一覧を取り直したら消した記録は使わない）
  const dismissedCount = dismissed.version === list.version ? dismissed.count : 0;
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

  /** 選択中のタブを押し直したら、最新を取り直して画面の先頭に戻る（timeline.md F-21） */
  function handleTabClick(e: MouseEvent, target: Tab) {
    if (target !== tab) return;
    e.preventDefault();
    showLatest();
  }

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
      <PostComposer onPosted={list.prepend} />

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
                  onClick={() => setDismissed({ version: list.version, count: newCount })}
                >
                  ×
                </button>
              </div>
            )}
          </div>,
          headerSlot,
        )}

      <PostList
        list={list}
        paused={returningToTop}
        empty={<EmptyMessage tab={tab} />}
        errorMessage="タイムラインを読み込めませんでした。"
      />
    </>
  );
}

function EmptyMessage({ tab }: { tab: Tab }) {
  if (tab === 'following') {
    return (
      <>
        <p>フォロー中のユーザーの投稿はまだありません。</p>
        <Link to="/search" className={listStyles.outline}>
          ユーザーを探す
        </Link>
      </>
    );
  }
  return <p>まだ投稿がありません</p>;
}
