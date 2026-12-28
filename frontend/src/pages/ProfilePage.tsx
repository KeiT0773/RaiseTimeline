import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { ApiError } from '../api/client';
import { fetchProfile, fetchUserPosts, type Profile } from '../api/users';
import { Avatar } from '../components/Avatar';
import { FollowButton } from '../components/FollowButton';
import { PostList } from '../components/PostList';
import listStyles from '../components/PostList.module.css';
import { usePostList } from '../hooks/usePostList';
import { formatYearMonth } from '../lib/time';
import styles from './ProfilePage.module.css';

/** プロフィール画面（SC-05。profile.md F-16、follow.md F-19・F-20）。別のユーザーに移ったら作り直す。 */
export function ProfilePage() {
  const { username = '' } = useParams();
  return <ProfileContent key={username} username={username} />;
}

function ProfileContent({ username }: { username: string }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [failure, setFailure] = useState<'notFound' | 'error' | null>(null);
  // 増やすと読み込み直す
  const [reloadCount, setReloadCount] = useState(0);
  const list = usePostList(
    useCallback((before?: string) => fetchUserPosts(username, before), [username]),
  );

  useEffect(() => {
    let active = true;
    fetchProfile(username)
      .then((found) => {
        if (active) setProfile(found);
      })
      .catch((err: unknown) => {
        if (active)
          setFailure(err instanceof ApiError && err.status === 404 ? 'notFound' : 'error');
      });
    return () => {
      active = false;
    };
  }, [username, reloadCount]);

  function reload() {
    setFailure(null);
    setReloadCount((count) => count + 1);
    list.reload();
  }

  if (failure === 'notFound') {
    return <p className={listStyles.message}>このユーザーは存在しません</p>;
  }
  if (failure === 'error') {
    return (
      <div className={listStyles.message} role="alert">
        <p>プロフィールを読み込めませんでした。</p>
        <button type="button" className={listStyles.outline} onClick={reload}>
          再読み込み
        </button>
      </div>
    );
  }
  if (!profile) return <p className={listStyles.message}>読み込み中…</p>;

  return (
    <>
      <section className={styles.profile} aria-label="プロフィール">
        <Avatar user={profile} size={96} />
        <div className={styles.head}>
          <div className={styles.names}>
            <h1 className={styles.name}>{profile.displayName}</h1>
            <span className={styles.handle}>@{profile.username}</span>
            {profile.followsMe && <span className={styles.badge}>フォローされています</span>}
          </div>
          {profile.me ? (
            <Link to="/settings/profile" className={listStyles.outline}>
              プロフィールを編集
            </Link>
          ) : (
            <FollowButton
              user={profile}
              onChange={(state) => setProfile((prev) => prev && { ...prev, ...state })}
            />
          )}
        </div>
        {profile.bio && <p className={styles.bio}>{profile.bio}</p>}
        <p className={styles.since}>{formatYearMonth(profile.createdAt)}から利用しています</p>
        <div className={styles.stats}>
          <span>
            投稿 <strong>{profile.postsCount}</strong>件
          </span>
          <span>
            <strong>{profile.followingCount}</strong> フォロー中
          </span>
          <span>
            <strong>{profile.followersCount}</strong> フォロワー
          </span>
        </div>
      </section>
      <PostList
        list={list}
        empty={<p>まだ投稿がありません</p>}
        errorMessage="投稿を読み込めませんでした。"
        onRemoved={() =>
          setProfile((prev) => prev && { ...prev, postsCount: Math.max(0, prev.postsCount - 1) })
        }
      />
    </>
  );
}
