import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { jsonResponse, stubApi } from '../test/fakeApi';
import { makeProfile, ME, page } from '../test/posts';
import { renderApp } from '../test/renderApp';

const AUTH = { 'GET /api/auth/me': { status: 200, body: ME } };
const FOLLOW = 'POST /api/users/hanako/follow';
const UNFOLLOW = 'DELETE /api/users/hanako/follow';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function stubHanako(
  profile: Parameters<typeof makeProfile>[0],
  handlers: Parameters<typeof stubApi>[0] = {},
) {
  return stubApi({
    ...AUTH,
    'GET /api/users/hanako': { status: 200, body: makeProfile(profile) },
    'GET /api/users/hanako/posts': page([]),
    ...handlers,
  });
}

function expectFollowers(count: number) {
  expect(screen.getByRole('region', { name: 'プロフィール' })).toHaveTextContent(
    `${count} フォロワー`,
  );
}

describe('フォロー / 解除（F-19）', () => {
  it('押すとすぐにボタンとフォロワー数が変わり、応答を待つ間は押せない', async () => {
    const user = userEvent.setup();
    const fetchMock = stubHanako({ followersCount: 2 });
    const original = fetchMock.getMockImplementation()!;
    let answer: (response: Response) => void = () => {};
    fetchMock.mockImplementation((input, init) =>
      String(input).endsWith('/follow')
        ? new Promise<Response>((resolve) => (answer = resolve))
        : original(input, init),
    );
    renderApp('/users/hanako');

    await user.click(await screen.findByRole('button', { name: 'フォローする' }));

    const button = screen.getByRole('button', { name: 'フォロー中' });
    expect(button).toBeDisabled();
    expectFollowers(3);

    // 他の人のフォローも含む、サーバーの最新の人数に合わせる
    answer(jsonResponse({ status: 200, body: { followersCount: 5, followedByMe: true } }));
    await waitFor(() => expect(button).toBeEnabled());
    expectFollowers(5);
  });

  it('[フォロー中] を押すと、確認なしで解除する', async () => {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, 'confirm');
    const fetchMock = stubHanako(
      { followersCount: 1, followedByMe: true },
      { [UNFOLLOW]: { status: 200, body: { followersCount: 0, followedByMe: false } } },
    );
    renderApp('/users/hanako');

    await user.click(await screen.findByRole('button', { name: 'フォロー中' }));

    const button = await screen.findByRole('button', { name: 'フォローする' });
    await waitFor(() => expect(button).toBeEnabled());
    expectFollowers(0);
    expect(confirm).not.toHaveBeenCalled();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(true);
  });

  it.each([
    [500, 'フォローできませんでした。'],
    [404, 'このユーザーは存在しません。'],
  ])('失敗（%i）したら元に戻し「%s」と表示する', async (status, message) => {
    const user = userEvent.setup();
    stubHanako({ followersCount: 2 }, { [FOLLOW]: { status } });
    renderApp('/users/hanako');

    await user.click(await screen.findByRole('button', { name: 'フォローする' }));

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'フォローする' })).toBeEnabled();
    expectFollowers(2);
  });

  it('自分のプロフィールにはボタンを出さない', async () => {
    stubApi({
      ...AUTH,
      'GET /api/users/taro': { status: 200, body: makeProfile({ ...ME, me: true }) },
      'GET /api/users/taro/posts': page([]),
    });
    renderApp('/users/taro');

    await screen.findByRole('region', { name: 'プロフィール' });
    expect(screen.queryByRole('button', { name: /フォロー/ })).not.toBeInTheDocument();
  });
});
