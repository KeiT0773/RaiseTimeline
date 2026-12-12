import { useEffect, useRef } from 'react';

/** 一覧の末尾がこの距離まで近づいたら、続きを読み込み始める */
const ROOT_MARGIN = '300px 0px';

type Props = {
  /** 一覧の末尾が画面に近づいた */
  onReach: () => void;
  /** true の間は見張らない（読み込み中・続きが無い・失敗した後など） */
  disabled: boolean;
};

/**
 * 一覧の末尾に置く目印。画面に近づいたら onReach を呼ぶ（timeline.md F-06 無限スクロール）。
 * 見張りを付け直すたびに、その時点で画面内にあれば一度呼ばれる。
 * そのため、続きを足しても末尾がまだ画面内にある（画面が縦に長い）ときも、続けて読み込める。
 */
export function InfiniteScrollTrigger({ onReach, disabled }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (disabled || !element) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) onReach();
      },
      { rootMargin: ROOT_MARGIN },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [disabled, onReach]);

  return <div ref={ref} aria-hidden="true" />;
}
