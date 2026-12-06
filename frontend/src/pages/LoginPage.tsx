import { useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router';
import { login } from '../api/auth';
import { ApiError, type FieldError } from '../api/client';
import { useAuth } from '../auth/useAuth';
import { FieldErrors } from './FieldErrors';
import { fieldAria } from './fieldAria';
import styles from './AuthForm.module.css';

/**
 * SC-01 ログイン画面（F-02）。
 * 成功後の画面の移動は GuestOnly が行う（ログイン前に開こうとしていた画面、なければ /）。
 */
export function LoginPage() {
  const { signIn } = useAuth();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [errors, setErrors] = useState<FieldError[]>([]);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    setMessage(null);
    setErrors([]);
    try {
      signIn(await login(email, password));
    } catch (err) {
      const apiError = err instanceof ApiError ? err : new ApiError(0, String(err));
      if (apiError.errors.length > 0) {
        // 入力が空など（400）は、該当する入力欄の下に表示する
        setErrors(apiError.errors);
      } else {
        // 401 は「メールアドレスまたはパスワードが正しくありません」（どちらが誤りかは伝えない）
        setMessage(apiError.detail);
        setPassword('');
      }
      setSubmitting(false);
    }
  }

  return (
    <form className={styles.auth} noValidate onSubmit={handleSubmit}>
      <span className={styles.logo}>RaiseTimeline</span>
      <h1 className={styles.title}>ログイン</h1>

      {message && (
        <div className={styles.formErrorBox} role="alert">
          {message}
        </div>
      )}

      <div className={styles.field}>
        <label htmlFor="login-email">メールアドレス</label>
        <input
          id="login-email"
          className={styles.input}
          type="email"
          autoComplete="email"
          required
          autoFocus
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          {...fieldAria('login', 'email', errors)}
        />
        <FieldErrors prefix="login" field="email" errors={errors} />
      </div>

      <div className={styles.field}>
        <label htmlFor="login-password">パスワード</label>
        <input
          id="login-password"
          className={styles.input}
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          {...fieldAria('login', 'password', errors)}
        />
        <FieldErrors prefix="login" field="password" errors={errors} />
      </div>

      <button type="submit" className={styles.submit} disabled={submitting}>
        ログイン
      </button>

      <p className={styles.authSwitch}>
        アカウントをお持ちでない方は{' '}
        {/* ログイン前に開こうとしていた画面を、新規登録の後にも引き継ぐ */}
        <Link to="/signup" state={location.state}>
          新規登録
        </Link>
      </p>
    </form>
  );
}
