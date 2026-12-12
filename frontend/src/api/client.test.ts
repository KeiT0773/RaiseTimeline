import { afterEach, describe, expect, it, vi } from 'vitest';
import { stubApi, UNAUTHORIZED } from '../test/fakeApi';
import { ApiError, apiFetch, onSessionExpired } from './client';

afterEach(() => {
  vi.unstubAllGlobals();
  document.cookie = 'XSRF-TOKEN=; max-age=0';
});

describe('apiFetch', () => {
  it('状態を変える要求に、Cookie の XSRF-TOKEN を X-XSRF-TOKEN ヘッダーで付ける', async () => {
    document.cookie = 'XSRF-TOKEN=abc123';
    const fetchMock = stubApi({ 'POST /api/auth/logout': { status: 204 } });

    await apiFetch('/api/auth/logout', { method: 'POST' });

    const headers = fetchMock.mock.calls[0][1]?.headers as Record<string, string>;
    expect(headers['X-XSRF-TOKEN']).toBe('abc123');
  });

  it('401 を受けたらトークンを更新して、元の要求をやり直す', async () => {
    let calls = 0;
    const fetchMock = stubApi({
      'GET /api/auth/me': () =>
        ++calls === 1
          ? UNAUTHORIZED
          : { status: 200, body: { id: 1, username: 'taro', displayName: '太郎' } },
      'POST /api/auth/refresh': { status: 204 },
    });

    await expect(apiFetch('/api/auth/me')).resolves.toEqual({
      id: 1,
      username: 'taro',
      displayName: '太郎',
    });
    expect(fetchMock.mock.calls.map(([url, init]) => `${init?.method} ${String(url)}`)).toEqual([
      'GET /api/auth/me',
      'POST /api/auth/refresh',
      'GET /api/auth/me',
    ]);
  });

  it('更新も 401 なら、401 の ApiError を投げ、ログインの期限切れを知らせる', async () => {
    stubApi({ 'GET /api/auth/me': UNAUTHORIZED, 'POST /api/auth/refresh': UNAUTHORIZED });
    const listener = vi.fn();
    const unsubscribe = onSessionExpired(listener);

    await expect(apiFetch('/api/auth/me')).rejects.toMatchObject({ status: 401 });
    expect(listener).toHaveBeenCalledOnce();
    unsubscribe();
  });

  it('ログインの 401 では更新を試みず、ProblemDetail の detail を返す', async () => {
    const fetchMock = stubApi({
      'POST /api/auth/login': {
        status: 401,
        body: { status: 401, detail: 'メールアドレスまたはパスワードが正しくありません' },
      },
    });

    const error = await apiFetch('/api/auth/login', { method: 'POST', body: {} }).catch(
      (e: unknown) => e,
    );

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).detail).toBe('メールアドレスまたはパスワードが正しくありません');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
