import { useEffect, useState } from 'react';
import { fetchNewPostCount, type Tab } from '../api/posts';

/** 新着の件数を問い合わせる間隔（timeline.md F-25） */
export const POLL_INTERVAL_MS = 30_000;

type Options = {
  tab: Tab;
  /** 一覧を最後に取得したときの先頭の位置（TimelinePage の headCursor）。これより新しい投稿を数える */
  after: string | null;
  /** 一覧を取り直した回数。変わったら、それまでの件数を捨てる */
  version: number;
  /** false の間は問い合わせない（一覧の読み込み中・失敗中） */
  enabled: boolean;
};

/**
 * 新しい投稿の件数を 30 秒ごとに問い合わせる（timeline.md F-25）。
 * 件数を知らせるだけで、一覧は変えない（押したときに TimelinePage が取り直す）。
 * ブラウザのタブが裏にある間は問い合わせず、表に戻ったらすぐ 1 回問い合わせる。
 * 問い合わせに失敗しても何もしない（次の回にもう一度問い合わせる）。
 */
export function useNewPostCount({ tab, after, version, enabled }: Options): number {
  // どの一覧に対する件数かを一緒に持ち、一覧が変わったら古い件数を使わない
  const key = `${tab}|${after ?? ''}|${version}`;
  const [result, setResult] = useState({ key: '', count: 0 });

  useEffect(() => {
    if (!enabled) return;
    let active = true;

    function check() {
      if (document.visibilityState === 'hidden') return;
      fetchNewPostCount(tab, after)
        .then((count) => {
          if (active) setResult({ key, count });
        })
        .catch(() => {
          // 次の回にもう一度問い合わせる
        });
    }

    function handleVisibilityChange() {
      if (document.visibilityState === 'visible') check();
    }

    const timer = window.setInterval(check, POLL_INTERVAL_MS);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [tab, after, key, enabled]);

  return result.key === key ? result.count : 0;
}
