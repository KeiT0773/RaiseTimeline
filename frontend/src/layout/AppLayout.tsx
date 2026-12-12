import { useState } from 'react';
import { Link, Outlet } from 'react-router';
import { useAuth } from '../auth/useAuth';
import styles from './AppLayout.module.css';

/**
 * ログイン後の画面（SC-03〜SC-07）に共通の枠。上に共通ヘッダー（画面設計 3.）を出し、中に各画面を入れる。
 */
export function AppLayout() {
  const { user, signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  async function handleLogout() {
    setSigningOut(true);
    // ログアウト後は RequireAuth がログイン画面へ移す（F-03）
    await signOut();
  }

  return (
    <>
      <header className={styles.header}>
        <div className={styles.inner}>
          <Link to="/" className={styles.logo}>
            RaiseTimeline
          </Link>
          {user && (
            <div className={styles.me}>
              <span className={styles.meName}>
                <span className={styles.name}>{user.displayName}</span>{' '}
                <span className={styles.handle}>@{user.username}</span>
              </span>
              <button
                type="button"
                className={styles.logout}
                disabled={signingOut}
                onClick={handleLogout}
              >
                ログアウト
              </button>
            </div>
          )}
        </div>
      </header>
      <main className={styles.main}>
        <Outlet />
      </main>
    </>
  );
}
