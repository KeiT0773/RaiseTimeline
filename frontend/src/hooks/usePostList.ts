import { useCallback, useEffect, useRef, useState } from 'react';
import type { Post, TimelinePage } from '../api/posts';

type Status = 'loading' | 'ready' | 'error';
type MoreStatus = 'idle' | 'loading' | 'error';

/** すでに表示している投稿を除いて、後ろに足す */
function appendUnique(current: Post[], more: Post[]): Post[] {
  const ids = new Set(current.map((post) => post.id));
  return [...current, ...more.filter((post) => !ids.has(post.id))];
}

/** 投稿の一覧の状態と操作。表示は PostList が行う */
export type PostListState = ReturnType<typeof usePostList>;

/**
 * 投稿の一覧の読み込み（timeline.md F-06 無限スクロール）。タイムラインとプロフィールで使う。
 *
 * @param fetchPage 1 ページ分を取得する関数。before があればその続き。
 *                  変わったら別の一覧とみなして最初から読み込むので、useCallback で固定して渡す
 */
export function usePostList(fetchPage: (before?: string) => Promise<TimelinePage>) {
  const [posts, setPosts] = useState<Post[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  // 一覧を最後に取得したときの先頭の位置。新着の件数（F-25）はこれより新しいものを数える
  const [headCursor, setHeadCursor] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>('loading');
  const [moreStatus, setMoreStatus] = useState<MoreStatus>('idle');
  // 一覧を最初から読み込んだ回数。増やすと最新の 20 件を取り直す
  const [version, setVersion] = useState(0);

  // 別の一覧に変わったら、前の一覧の投稿を消す（描画中に state を合わせる。React の「props の変化に state を合わせる」書き方）
  const [shown, setShown] = useState(() => fetchPage);
  if (shown !== fetchPage) {
    setShown(() => fetchPage);
    setPosts([]);
    setNextCursor(null);
    setHeadCursor(null);
    setStatus('loading');
    setMoreStatus('idle');
    setVersion((count) => count + 1);
  }

  // 一覧を切り替えたり取り直したりしたときに、古い要求の応答を捨てるための番号
  const generation = useRef(0);

  // 最新の 20 件を読み込む（開いたとき・一覧を切り替えたとき・取り直すとき）
  useEffect(() => {
    const current = ++generation.current;
    fetchPage()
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
  }, [fetchPage, version]);

  /** 最新の 20 件を取り直す */
  const reload = useCallback(() => {
    setStatus('loading');
    setMoreStatus('idle');
    setVersion((count) => count + 1);
  }, []);

  /** 続きの 20 件を下に足す（F-06） */
  const loadMore = useCallback(async () => {
    if (!nextCursor) return;
    const current = generation.current;
    setMoreStatus('loading');
    try {
      const page = await fetchPage(nextCursor);
      if (current !== generation.current) return;
      setPosts((prev) => appendUnique(prev, page.posts));
      setNextCursor(page.nextCursor);
      setMoreStatus('idle');
    } catch {
      // 失敗したら [再試行] を押すまで読み込み直さない（timeline.md F-06）
      if (current === generation.current) setMoreStatus('error');
    }
  }, [fetchPage, nextCursor]);

  /** 自分の投稿を先頭に足す */
  const prepend = useCallback((post: Post) => setPosts((prev) => [post, ...prev]), []);

  /** 投稿の変わった項目だけを書き換える */
  const change = useCallback((id: number, changes: Partial<Post>) => {
    setPosts((prev) => prev.map((post) => (post.id === id ? { ...post, ...changes } : post)));
  }, []);

  const remove = useCallback((id: number) => {
    setPosts((prev) => prev.filter((post) => post.id !== id));
  }, []);

  return {
    posts,
    status,
    moreStatus,
    hasMore: nextCursor !== null,
    headCursor,
    version,
    reload,
    loadMore,
    prepend,
    change,
    remove,
  };
}
