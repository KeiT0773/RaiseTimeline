// Vitest の全テストで共通の設定。vite.config.ts の test.setupFiles から読み込まれる。
import { cleanup, configure } from '@testing-library/react';
import { afterEach, beforeEach } from 'vitest';
// toBeInTheDocument() などの DOM 向けマッチャーを expect に追加する。
import '@testing-library/jest-dom/vitest';
import { installFakeIntersectionObserver } from './intersectionObserver';

// 要素が現れるのを待つ時間。既定の 1 秒では、PC の負荷が高いときに時間切れで失敗することがある。
configure({ asyncUtilTimeout: 3000 });

// jsdom に無い、または動かないブラウザの機能を置き換える。
beforeEach(() => {
  installFakeIntersectionObserver();
  // jsdom の scrollTo は「未実装」と出力するだけなので、何もしない関数にする
  window.scrollTo = () => {};
});

// 各テストの後に描画した DOM を片付ける。
// Testing Library の自動クリーンアップは globals: true が前提のため、明示的に行う。
afterEach(() => {
  cleanup();
});
