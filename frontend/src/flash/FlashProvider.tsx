import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { FlashContext, type FlashKind } from './flashContext';
import styles from './Flash.module.css';

/** お知らせを表示しておく時間（ミリ秒） */
const DURATION = 3000;

type Message = { id: number; text: string; kind: FlashKind };

/**
 * 「投稿しました」などのお知らせ（フラッシュメッセージ）を画面の下に出す。
 * 画面を移ってもお知らせが残るよう、レイアウトより外側に置く（削除後にタイムラインへ移る場合など）。
 */
export function FlashProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<Message | null>(null);

  const flash = useCallback((text: string, kind: FlashKind = 'success') => {
    setMessage({ id: Date.now(), text, kind });
  }, []);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), DURATION);
    return () => clearTimeout(timer);
  }, [message]);

  const value = useMemo(() => ({ flash }), [flash]);

  return (
    <FlashContext value={value}>
      {children}
      {/* 読み上げソフトにも伝わるよう、領域は常に置いておき中身だけを入れ替える */}
      <div role="status" aria-live="polite" className={styles.region}>
        {message && (
          <p
            key={message.id}
            className={`${styles.flash} ${message.kind === 'error' ? styles.error : ''}`}
          >
            {message.text}
          </p>
        )}
      </div>
    </FlashContext>
  );
}
