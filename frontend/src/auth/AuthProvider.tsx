import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { fetchMe, logout, type User } from '../api/auth';
import { onSessionExpired } from '../api/client';
import { AuthContext } from './authContext';

/**
 * ログイン状態を画面全体に配る。
 * 起動時に GET /api/auth/me を呼び、ログイン中かどうかを確かめる。この応答で CSRF のトークン
 * （XSRF-TOKEN の Cookie）も受け取るので、ログインなどの POST はこの後に呼べる（API 設計書 2.3・3.6）。
 * アクセストークンが期限切れでも、apiFetch がトークンを更新してやり直す。
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetchMe()
      .then((me) => {
        if (active) setUser(me);
      })
      .catch(() => {
        // 401（未ログイン）・通信の失敗のどちらも未ログインとして扱う
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // 画面の操作中にログインの期限が切れたら、未ログインにする（RequireAuth がログイン画面へ移す）
  useEffect(() => onSessionExpired(() => setUser(null)), []);

  const signIn = useCallback((u: User) => setUser(u), []);

  // 保存の応答を待つ間にログアウトしていたら、ログイン中の状態に戻さない
  const updateUser = useCallback((u: User) => setUser((prev) => prev && u), []);

  const signOut = useCallback(async () => {
    try {
      await logout();
    } finally {
      // API が失敗しても、画面は未ログインの状態に戻す
      setUser(null);
    }
  }, []);

  const value = useMemo(
    () => ({ user, loading, signIn, updateUser, signOut }),
    [user, loading, signIn, updateUser, signOut],
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}
