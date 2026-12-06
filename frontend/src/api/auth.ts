// 認証の API（API 設計書 3.）
import { apiFetch } from './client';

/** ログイン中の利用者の情報（API 設計書 3.1） */
export type User = {
  id: number;
  username: string;
  displayName: string;
};

export type SignupInput = {
  username: string;
  displayName: string;
  email: string;
  password: string;
  passwordConfirmation: string;
};

/** ログイン中の利用者を取得する。未ログインなら ApiError（401）。CSRF のトークンもこの応答で受け取る */
export function fetchMe(): Promise<User> {
  return apiFetch<User>('/api/auth/me');
}

export function login(email: string, password: string): Promise<User> {
  return apiFetch<User>('/api/auth/login', { method: 'POST', body: { email, password } });
}

export function signup(input: SignupInput): Promise<User> {
  return apiFetch<User>('/api/auth/signup', { method: 'POST', body: input });
}

export function logout(): Promise<void> {
  return apiFetch<void>('/api/auth/logout', { method: 'POST' });
}
