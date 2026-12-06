import { useContext } from 'react';
import { AuthContext, type AuthState } from './authContext';

/** ログイン状態を読む。AuthProvider の内側でだけ使える */
export function useAuth(): AuthState {
  const state = useContext(AuthContext);
  if (!state) throw new Error('useAuth は AuthProvider の内側で使ってください');
  return state;
}
