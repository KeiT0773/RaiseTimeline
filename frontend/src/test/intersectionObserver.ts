// jsdom には IntersectionObserver が無いため、テスト用の偽物を置く（無限スクロールの目印で使う）。
// reachEnd() を呼ぶと、見張っている要素がすべて画面に入ったことにする。
import { act } from '@testing-library/react';
import { expect, vi } from 'vitest';

const observers = new Set<FakeIntersectionObserver>();

class FakeIntersectionObserver {
  private readonly callback: IntersectionObserverCallback;
  private readonly targets = new Set<Element>();

  constructor(callback: IntersectionObserverCallback) {
    this.callback = callback;
    observers.add(this);
  }

  observe(target: Element) {
    this.targets.add(target);
  }

  unobserve(target: Element) {
    this.targets.delete(target);
  }

  disconnect() {
    this.targets.clear();
    observers.delete(this);
  }

  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }

  trigger() {
    const entries = [...this.targets].map(
      (target) => ({ target, isIntersecting: true }) as IntersectionObserverEntry,
    );
    if (entries.length > 0) this.callback(entries, this as unknown as IntersectionObserver);
  }
}

export function installFakeIntersectionObserver() {
  observers.clear();
  window.IntersectionObserver = FakeIntersectionObserver as unknown as typeof IntersectionObserver;
}

/** 一覧の末尾を見張っているか（続きが無いとき・読み込み中は見張らない） */
export function isWatchingEnd(): boolean {
  return observers.size > 0;
}

/**
 * 一覧の末尾までスクロールしたことにする。
 * 投稿が表示された直後は、まだ見張りが付け直されていないことがあるため、付くのを待つ。
 */
export async function reachEnd() {
  await vi.waitFor(() => expect(isWatchingEnd()).toBe(true));
  act(() => {
    for (const observer of [...observers]) observer.trigger();
  });
}
