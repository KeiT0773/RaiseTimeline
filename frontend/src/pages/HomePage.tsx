import { useState } from 'react';
import { useAuth } from '../auth/useAuth';
import styles from './HomePage.module.css';

/**
 * ログイン後の仮の画面。ログインできたことを確かめるためのもので、
 * タイムライン（SC-03）を実装するときに置き換える。
 */
export function HomePage() {
  const { user, signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  if (!user) return null;

  async function handleLogout() {
    setSigningOut(true);
    // ログアウト後は RequireAuth がログイン画面へ移す（F-03）
    await signOut();
  }

  return (
    <main className={styles.home}>
      <div className={styles.card}>
        <h1 className={styles.title}>ログイン成功</h1>
        <p>
          {user.displayName}（@{user.username}）としてログインしています。
        </p>
        <button
          type="button"
          className={styles.logout}
          disabled={signingOut}
          onClick={handleLogout}
        >
          ログアウト
        </button>
      </div>
    </main>
  );
}
