import { createContext } from 'react';
import type { User } from '../api/auth';

export type AuthState = {
  /** ログイン中の利用者。未ログインなら null */
  user: User | null;
  /** 起動時のログイン状態の確認（GET /api/auth/me）が終わるまで true */
  loading: boolean;
  /** ログイン・新規登録に成功したときに呼ぶ */
  signIn: (user: User) => void;
  /** ログアウトの API を呼び、未ログインの状態にする */
  signOut: () => Promise<void>;
};

export const AuthContext = createContext<AuthState | null>(null);
