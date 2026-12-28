import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { ApiError, type FieldError } from '../api/client';
import { fetchProfile, updateProfile, type Profile } from '../api/users';
import { useAuth } from '../auth/useAuth';
import { CharCounter } from '../components/CharCounter';
import listStyles from '../components/PostList.module.css';
import { useFlash } from '../flash/useFlash';
import { BIO_MAX_LENGTH, countChars } from '../lib/text';
import formStyles from './AuthForm.module.css';
import { FieldErrors } from './FieldErrors';
import { fieldAria } from './fieldAria';
import styles from './ProfileEditPage.module.css';

/**
 * プロフィール編集画面（SC-06。profile.md F-18）。
 * アイコンの設定・削除は、画像添付（F-17）と一緒に後で作る。
 */
export function ProfileEditPage() {
  const { user } = useAuth();
  const username = user?.username ?? '';
  const [profile, setProfile] = useState<Profile | null>(null);
  const [failed, setFailed] = useState(false);
  // 増やすと読み込み直す
  const [reloadCount, setReloadCount] = useState(0);

  // 今の自己紹介はログイン情報（/me）に含まれないため、プロフィールの API から取る
  useEffect(() => {
    let active = true;
    fetchProfile(username)
      .then((found) => {
        if (active) setProfile(found);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [username, reloadCount]);

  return (
    <>
      <div className={styles.bar}>
        <Link to={`/users/${encodeURIComponent(username)}`} className={styles.back}>
          ← 戻る
        </Link>
        <h1 className={styles.title}>プロフィールを編集</h1>
      </div>
      {profile ? (
        <ProfileForm profile={profile} />
      ) : failed ? (
        <div className={listStyles.message} role="alert">
          <p>プロフィールを読み込めませんでした。</p>
          <button
            type="button"
            className={listStyles.outline}
            onClick={() => {
              setFailed(false);
              setReloadCount((count) => count + 1);
            }}
          >
            再読み込み
          </button>
        </div>
      ) : (
        <p className={listStyles.message}>読み込み中…</p>
      )}
    </>
  );
}

function ProfileForm({ profile }: { profile: Profile }) {
  const { updateUser } = useAuth();
  const { flash } = useFlash();
  const navigate = useNavigate();
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [bio, setBio] = useState(profile.bio ?? '');
  const [errors, setErrors] = useState<FieldError[]>([]);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const displayNameRef = useRef<HTMLInputElement>(null);

  const profilePath = `/users/${encodeURIComponent(profile.username)}`;
  const bioLength = countChars(bio);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (saving || bioLength > BIO_MAX_LENGTH) return;
    setSaving(true);
    setErrors([]);
    setFailed(false);
    try {
      const saved = await updateProfile({ displayName, bio });
      // 共通ヘッダーの表示名も変える
      updateUser({ id: saved.id, username: saved.username, displayName: saved.displayName });
      flash('プロフィールを更新しました');
      void navigate(profilePath);
    } catch (err) {
      // 失敗しても入力した内容は消さない（profile.md 8.）
      const fieldErrors = err instanceof ApiError ? err.errors : [];
      setErrors(fieldErrors);
      setFailed(fieldErrors.length === 0);
      if (fieldErrors.some((error) => error.field === 'displayName')) {
        displayNameRef.current?.focus();
      }
      setSaving(false);
    }
  }

  return (
    <form className={styles.form} noValidate onSubmit={handleSubmit}>
      {failed && (
        <div className={formStyles.formErrorBox} role="alert">
          保存できませんでした。
        </div>
      )}
      <div className={formStyles.field}>
        <p className={styles.label}>ユーザー名</p>
        <p className={styles.username}>@{profile.username}（変更できません）</p>
      </div>
      <div className={formStyles.field}>
        <label htmlFor="profile-displayName">表示名</label>
        <input
          ref={displayNameRef}
          id="profile-displayName"
          className={formStyles.input}
          type="text"
          autoComplete="nickname"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          {...fieldAria('profile', 'displayName', errors)}
        />
        <FieldErrors prefix="profile" field="displayName" errors={errors} />
      </div>
      <div className={formStyles.field}>
        <label htmlFor="profile-bio">自己紹介</label>
        <textarea
          id="profile-bio"
          className={`${formStyles.input} ${styles.bio}`}
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          {...fieldAria('profile', 'bio', errors)}
        />
        <div className={styles.counter}>
          <CharCounter length={bioLength} max={BIO_MAX_LENGTH} />
        </div>
        <FieldErrors prefix="profile" field="bio" errors={errors} />
      </div>
      <div className={styles.actions}>
        <Link to={profilePath} className={styles.cancel}>
          キャンセル
        </Link>
        <button
          type="submit"
          className={styles.save}
          disabled={saving || bioLength > BIO_MAX_LENGTH}
        >
          保存する
        </button>
      </div>
    </form>
  );
}
