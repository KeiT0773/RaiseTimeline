import { useState } from 'react';
import { Link, Outlet } from 'react-router';
import { useAuth } from '../auth/useAuth';
import { Avatar } from '../components/Avatar';
import styles from './AppLayout.module.css';
import { HeaderSlotContext } from './headerSlot';

/**
 * ログイン後の画面（SC-03〜SC-07）に共通の枠。上に共通ヘッダー（画面設計 3.）を出し、中に各画面を入れる。
 */
export function AppLayout() {
  const { user, signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  // ヘッダーのすぐ下の差し込み口（headerSlot.ts）。描画されたら要素を受け取り、各画面へ渡す
  const [slot, setSlot] = useState<HTMLElement | null>(null);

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
              <Link to={`/users/${encodeURIComponent(user.username)}`} className={styles.meLink}>
                <Avatar user={user} size={28} />
                <span className={styles.meName}>
                  <span className={styles.name}>{user.displayName}</span>{' '}
                  <span className={styles.handle}>@{user.username}</span>
                </span>
              </Link>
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
        <div ref={setSlot} className={styles.slot} />
      </header>
      <main className={styles.main}>
        <HeaderSlotContext value={slot}>
          <Outlet />
        </HeaderSlotContext>
      </main>
    </>
  );
}
