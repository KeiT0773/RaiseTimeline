import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { stubApi, UNAUTHORIZED } from './test/fakeApi';
import { renderApp } from './test/renderApp';

const TARO = { id: 1, username: 'taro', displayName: '山田太郎' };

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('App', () => {
  it('未ログインで / を開くと、ログイン画面に移る', async () => {
    stubApi({ 'GET /api/auth/me': UNAUTHORIZED, 'POST /api/auth/refresh': UNAUTHORIZED });
    renderApp('/');

    expect(await screen.findByRole('heading', { name: 'ログイン' })).toBeInTheDocument();
  });

  it('ログイン中に /login を開くと、タイムラインに移る', async () => {
    stubApi({
      'GET /api/auth/me': { status: 200, body: TARO },
      'GET /api/posts': { status: 200, body: { posts: [], nextCursor: null, headCursor: null } },
    });
    renderApp('/login');

    expect(await screen.findByRole('textbox', { name: '投稿の本文' })).toBeInTheDocument();
    // 共通ヘッダーにログイン中の利用者を表示する
    expect(screen.getByRole('banner')).toHaveTextContent('山田太郎 @taro');
  });
});
