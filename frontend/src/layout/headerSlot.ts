import { createContext, use } from 'react';

/**
 * 共通ヘッダーのすぐ下に置いた差し込み口（AppLayout が用意する）。
 * 画面に固定して浮かべたいもの（新着のお知らせ。timeline.md F-25）を createPortal でここへ描画する。
 * ヘッダーと一緒に画面上部に固定されるので、ヘッダーの高さが画面幅で変わっても、常にそのすぐ下に出る。
 */
export const HeaderSlotContext = createContext<HTMLElement | null>(null);

/** 差し込み口の要素。AppLayout の外、または描画の直後でまだ用意できていないときは null */
export function useHeaderSlot(): HTMLElement | null {
  return use(HeaderSlotContext);
}
