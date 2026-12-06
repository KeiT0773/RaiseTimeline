// テスト用に fetch を差し替える。'POST /api/auth/login' のような「メソッド パス」ごとに応答を決める。
import { vi } from 'vitest';

type Reply = { status: number; body?: unknown };
type Handler = Reply | ((init: RequestInit | undefined) => Reply);

export function jsonResponse({ status, body }: Reply): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': status >= 400 ? 'application/problem+json' : 'application/json' },
  });
}

/** fetch を差し替え、呼ばれた要求を記録するモック関数を返す。登録していない要求は 404 */
export function stubApi(handlers: Record<string, Handler>) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${String(input)}`;
    const handler = handlers[key];
    if (!handler) return jsonResponse({ status: 404, body: { detail: `未定義：${key}` } });
    return jsonResponse(typeof handler === 'function' ? handler(init) : handler);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

export const UNAUTHORIZED: Reply = {
  status: 401,
  body: { status: 401, detail: 'ログインしてください' },
};
