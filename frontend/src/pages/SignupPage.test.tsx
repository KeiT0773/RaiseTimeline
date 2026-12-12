import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { stubApi, UNAUTHORIZED } from '../test/fakeApi';
import { renderApp } from '../test/renderApp';

afterEach(() => {
  vi.unstubAllGlobals();
});

async function fillForm() {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText(/^ユーザー名/), 'Hanako');
  await user.type(screen.getByLabelText('表示名'), '山田花子');
  await user.type(screen.getByLabelText('メールアドレス'), 'hanako@example.com');
  await user.type(screen.getByLabelText(/^パスワード（8/), 'password123');
  await user.type(screen.getByLabelText('パスワード（確認）'), 'password123');
  await user.click(screen.getByRole('button', { name: '登録する' }));
}

describe('SignupPage', () => {
  it('登録に成功すると、そのままログイン状態になりタイムラインに移る', async () => {
    const fetchMock = stubApi({
      'GET /api/auth/me': UNAUTHORIZED,
      'POST /api/auth/refresh': UNAUTHORIZED,
      'POST /api/auth/signup': {
        status: 201,
        body: { id: 5, username: 'Hanako', displayName: '山田花子' },
      },
      'GET /api/posts': { status: 200, body: { posts: [], nextCursor: null, headCursor: null } },
    });
    renderApp('/signup');

    await fillForm();

    expect(await screen.findByRole('textbox', { name: '投稿の本文' })).toBeInTheDocument();
    const call = fetchMock.mock.calls.find(([url]) => url === '/api/auth/signup');
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({
      username: 'Hanako',
      displayName: '山田花子',
      email: 'hanako@example.com',
      password: 'password123',
      passwordConfirmation: 'password123',
    });
  });

  it('重複（409）のとき、該当する入力欄の下にエラーを表示する', async () => {
    stubApi({
      'GET /api/auth/me': UNAUTHORIZED,
      'POST /api/auth/refresh': UNAUTHORIZED,
      'POST /api/auth/signup': {
        status: 409,
        body: {
          status: 409,
          detail: '既に使われている値があります',
          errors: [
            { field: 'username', message: 'このユーザー名は既に使われています' },
            { field: 'email', message: 'このメールアドレスは既に登録されています' },
          ],
        },
      },
    });
    renderApp('/signup');

    await fillForm();

    const username = await screen.findByLabelText(/^ユーザー名/);
    expect(username).toHaveAttribute('aria-invalid', 'true');
    expect(username).toHaveAccessibleDescription('このユーザー名は既に使われています');
    expect(screen.getByLabelText('メールアドレス')).toHaveAccessibleDescription(
      'このメールアドレスは既に登録されています',
    );
    expect(username).toHaveFocus();
    expect(screen.queryByRole('textbox', { name: '投稿の本文' })).not.toBeInTheDocument();
  });
});
