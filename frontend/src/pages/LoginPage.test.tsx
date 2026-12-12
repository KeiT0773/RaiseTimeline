import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { stubApi, UNAUTHORIZED } from '../test/fakeApi';
import { renderApp } from '../test/renderApp';

const TARO = { id: 1, username: 'taro', displayName: '山田太郎' };

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('LoginPage', () => {
  it('ログインに成功するとタイムラインに移り、ログアウトでログイン画面に戻る', async () => {
    const user = userEvent.setup();
    const fetchMock = stubApi({
      'GET /api/auth/me': UNAUTHORIZED,
      'POST /api/auth/refresh': UNAUTHORIZED,
      'POST /api/auth/login': { status: 200, body: TARO },
      'POST /api/auth/logout': { status: 204 },
      'GET /api/posts': { status: 200, body: { posts: [], nextCursor: null, headCursor: null } },
    });
    renderApp('/login');

    await user.type(await screen.findByLabelText('メールアドレス'), 'taro@example.com');
    await user.type(screen.getByLabelText('パスワード'), 'password123');
    await user.click(screen.getByRole('button', { name: 'ログイン' }));

    expect(await screen.findByRole('textbox', { name: '投稿の本文' })).toBeInTheDocument();
    const loginCall = fetchMock.mock.calls.find(([url]) => url === '/api/auth/login');
    expect(JSON.parse(String(loginCall?.[1]?.body))).toEqual({
      email: 'taro@example.com',
      password: 'password123',
    });

    await user.click(screen.getByRole('button', { name: 'ログアウト' }));
    expect(await screen.findByRole('heading', { name: 'ログイン' })).toBeInTheDocument();
  });

  it('ログインに失敗すると、文言を表示してパスワード欄を空にする', async () => {
    const user = userEvent.setup();
    stubApi({
      'GET /api/auth/me': UNAUTHORIZED,
      'POST /api/auth/refresh': UNAUTHORIZED,
      'POST /api/auth/login': {
        status: 401,
        body: { status: 401, detail: 'メールアドレスまたはパスワードが正しくありません' },
      },
    });
    renderApp('/login');

    await user.type(await screen.findByLabelText('メールアドレス'), 'taro@example.com');
    await user.type(screen.getByLabelText('パスワード'), 'wrong-password');
    await user.click(screen.getByRole('button', { name: 'ログイン' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'メールアドレスまたはパスワードが正しくありません',
    );
    expect(screen.getByLabelText('パスワード')).toHaveValue('');
  });
});
