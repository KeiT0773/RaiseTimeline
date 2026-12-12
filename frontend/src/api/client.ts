// バックエンドの API を呼ぶ共通の関数（API 設計書 2.）。
// 画面のコンポーネントは fetch を直接呼ばず、src/api/ の関数を経由する。

/** 項目ごとのエラー（API 設計書 2.4 の errors の要素） */
export type FieldError = { field: string; message: string };

/** API がエラー（ProblemDetail）を返したときに投げる例外 */
export class ApiError extends Error {
  readonly status: number;
  readonly detail: string;
  readonly errors: FieldError[];

  constructor(status: number, detail: string, errors: FieldError[] = []) {
    super(detail);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
    this.errors = errors;
  }
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

type Options = { method?: Method; body?: unknown };

const REFRESH_PATH = '/api/auth/refresh';

// 401 を受けてもトークンの更新を試みない API。
// ログイン・新規登録の 401 は「入力の誤り」、更新・ログアウトは更新しても意味がないため。
const NO_REFRESH_PATHS = new Set([
  '/api/auth/login',
  '/api/auth/signup',
  REFRESH_PATH,
  '/api/auth/logout',
]);

const FALLBACK_DETAIL = '通信に失敗しました。時間をおいてもう一度お試しください';

/** Cookie の XSRF-TOKEN の値を読む。ログイン後に変わることがあるので、送るたびに読み直す（API 設計書 2.3） */
function readXsrfToken(): string | null {
  const entry = document.cookie.split('; ').find((c) => c.startsWith('XSRF-TOKEN='));
  return entry ? decodeURIComponent(entry.slice('XSRF-TOKEN='.length)) : null;
}

async function send(path: string, { method = 'GET', body }: Options): Promise<Response> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (method !== 'GET') {
    const token = readXsrfToken();
    if (token) headers['X-XSRF-TOKEN'] = token;
  }
  return fetch(path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: 'same-origin',
  });
}

// 同時に複数の要求が 401 になっても、更新の API は 1 回だけ呼ぶ。
// 更新するとリフレッシュトークンが作り直され、古い値は使えなくなるため（auth.md 3.）。
let refreshing: Promise<boolean> | null = null;

function refreshTokens(): Promise<boolean> {
  refreshing ??= send(REFRESH_PATH, { method: 'POST' })
    .then((res) => res.ok)
    .catch(() => false)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

async function toApiError(res: Response): Promise<ApiError> {
  try {
    const problem = (await res.json()) as { detail?: string; errors?: FieldError[] };
    return new ApiError(res.status, problem.detail ?? FALLBACK_DETAIL, problem.errors ?? []);
  } catch {
    // 本文が JSON でない（プロキシのエラーなど）
    return new ApiError(res.status, FALLBACK_DETAIL);
  }
}

// トークンの更新にも失敗した（ログインの期限が切れた）ときに呼ぶ関数。AuthProvider が登録する。
let sessionExpiredListener: (() => void) | null = null;

/**
 * ログインの期限が切れたときに呼ぶ関数を登録する。登録を解除する関数を返す。
 * 画面は、更新も 401 ならログイン画面へ移す（API 設計書 2.2）。
 */
export function onSessionExpired(listener: () => void): () => void {
  sessionExpiredListener = listener;
  return () => {
    if (sessionExpiredListener === listener) sessionExpiredListener = null;
  };
}

/**
 * API を呼び、応答の本文（JSON）を返す。204 のときは undefined を返す。
 * 401 を受けたら、トークンを 1 回だけ更新して元の要求をやり直す（API 設計書 2.2）。
 * 更新にも失敗したら、onSessionExpired で登録した関数を呼ぶ（ログイン画面へ移すため）。
 * 失敗したら ApiError を投げる。
 */
export async function apiFetch<T>(path: string, options: Options = {}): Promise<T> {
  let res: Response;
  try {
    res = await send(path, options);
    if (res.status === 401 && !NO_REFRESH_PATHS.has(path)) {
      if (await refreshTokens()) {
        res = await send(path, options);
      } else {
        sessionExpiredListener?.();
      }
    }
  } catch {
    // サーバーに接続できない
    throw new ApiError(0, FALLBACK_DETAIL);
  }

  if (!res.ok) throw await toApiError(res);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}
