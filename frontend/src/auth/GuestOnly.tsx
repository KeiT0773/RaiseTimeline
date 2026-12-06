import type { ReactNode } from 'react';
import { Navigate, useLocation, type Location } from 'react-router';
import { useAuth } from './useAuth';

/**
 * ログイン画面・新規登録画面を囲む。ログイン中なら別の画面へ移す（auth.md 3.）。
 * ログイン・新規登録に成功したときの移動もここで行う：ログイン前に開こうとしていた画面
 * （RequireAuth が state.from に入れたもの）があればそこへ、なければタイムライン（/）へ（F-02）。
 */
export function GuestOnly({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return null;
  if (user) {
    const from = (location.state as { from?: Location } | null)?.from;
    const to = from ? `${from.pathname}${from.search}${from.hash}` : '/';
    return <Navigate to={to} replace />;
  }
  return children;
}
