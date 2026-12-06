import { useRef, useState, type FormEvent, type InputHTMLAttributes } from 'react';
import { Link, useLocation } from 'react-router';
import { signup, type SignupInput } from '../api/auth';
import { ApiError, type FieldError } from '../api/client';
import { useAuth } from '../auth/useAuth';
import styles from './AuthForm.module.css';
import { FieldErrors } from './FieldErrors';
import { fieldAria } from './fieldAria';

type Field = keyof SignupInput;

/** 入力欄の並び順（エラー時に最初の誤りの欄へフォーカスするのにも使う） */
const FIELDS: {
  name: Field;
  label: string;
  type: InputHTMLAttributes<HTMLInputElement>['type'];
  autoComplete: string;
}[] = [
  {
    name: 'username',
    label: 'ユーザー名（半角英数字と _、3〜15 文字。後から変更できません）',
    type: 'text',
    autoComplete: 'username',
  },
  { name: 'displayName', label: '表示名', type: 'text', autoComplete: 'nickname' },
  { name: 'email', label: 'メールアドレス', type: 'email', autoComplete: 'email' },
  {
    name: 'password',
    label: 'パスワード（8 文字以上）',
    type: 'password',
    autoComplete: 'new-password',
  },
  {
    name: 'passwordConfirmation',
    label: 'パスワード（確認）',
    type: 'password',
    autoComplete: 'new-password',
  },
];

const EMPTY: SignupInput = {
  username: '',
  displayName: '',
  email: '',
  password: '',
  passwordConfirmation: '',
};

/**
 * SC-02 新規登録画面（F-01）。
 * 入力の検証はサーバーに任せ、400・409 の errors を該当する入力欄の下に表示する（auth.md 5.、API 設計書 3.2）。
 * 成功するとそのままログイン状態になり、GuestOnly がタイムライン（/）へ移す。
 */
export function SignupPage() {
  const { signIn } = useAuth();
  const location = useLocation();
  const [values, setValues] = useState<SignupInput>(EMPTY);
  const [message, setMessage] = useState<string | null>(null);
  const [errors, setErrors] = useState<FieldError[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const inputs = useRef<Partial<Record<Field, HTMLInputElement | null>>>({});

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    setMessage(null);
    setErrors([]);
    try {
      signIn(await signup(values));
    } catch (err) {
      const apiError = err instanceof ApiError ? err : new ApiError(0, String(err));
      const fieldErrors = apiError.errors.filter((x) => FIELDS.some((f) => f.name === x.field));
      if (fieldErrors.length > 0) {
        setErrors(fieldErrors);
        const first = FIELDS.find((f) => fieldErrors.some((x) => x.field === f.name));
        if (first) inputs.current[first.name]?.focus();
      } else {
        setMessage(apiError.detail);
      }
      setSubmitting(false);
    }
  }

  return (
    <form className={styles.auth} noValidate onSubmit={handleSubmit}>
      <span className={styles.logo}>RaiseTimeline</span>
      <h1 className={styles.title}>アカウントを作成</h1>

      {message && (
        <div className={styles.formErrorBox} role="alert">
          {message}
        </div>
      )}

      {FIELDS.map((f, i) => {
        const input = (
          <input
            ref={(el) => {
              inputs.current[f.name] = el;
            }}
            id={`signup-${f.name}`}
            className={styles.input}
            type={f.type}
            autoComplete={f.autoComplete}
            autoFocus={i === 0}
            maxLength={f.name === 'username' ? 15 : undefined}
            value={values[f.name]}
            onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))}
            {...fieldAria('signup', f.name, errors)}
          />
        );
        return (
          <div key={f.name} className={styles.field}>
            <label htmlFor={`signup-${f.name}`}>{f.label}</label>
            {f.name === 'username' ? (
              // ユーザー名は先頭の @ を入力しない。入力欄の前に @ を表示しておく（auth.md F-01）
              <div className={styles.inputPrefix}>
                <span aria-hidden="true">@</span>
                {input}
              </div>
            ) : (
              input
            )}
            <FieldErrors prefix="signup" field={f.name} errors={errors} />
          </div>
        );
      })}

      <button type="submit" className={styles.submit} disabled={submitting}>
        登録する
      </button>

      <p className={styles.authSwitch}>
        既にアカウントをお持ちの方は{' '}
        <Link to="/login" state={location.state}>
          ログイン
        </Link>
      </p>
    </form>
  );
}
