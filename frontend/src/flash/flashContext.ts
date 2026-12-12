import { createContext } from 'react';

export type FlashKind = 'success' | 'error';

export type FlashState = {
  /** 画面の下にお知らせを出す（画面設計 4. 共通 UI ルール）。数秒で消える */
  flash: (message: string, kind?: FlashKind) => void;
};

export const FlashContext = createContext<FlashState | null>(null);
