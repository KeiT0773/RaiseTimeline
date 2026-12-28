import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { stubApi } from '../test/fakeApi';
import { isWatchingEnd, reachEnd } from '../test/intersectionObserver';
import { makePost, makeProfile, ME, page } from '../test/posts';
import { renderApp } from '../test/renderApp';

const AUTH = { 'GET /api/auth/me': { status: 200, body: ME } };
const USER = 'GET /api/users/hanako';
const POSTS = 'GET /api/users/hanako/posts';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function region() {
  return screen.findByRole('region', { name: 'プロフィール' });
}

describe('ProfilePage 表示（F-16・F-20）', () => {
  it('名前・自己紹介・登録月・件数・フォローの状態と、投稿の一覧を表示する', async () => {
    stubApi({
      ...AUTH,
      [USER]: {
        status: 200,
        body: makeProfile({
          bio: '<b>太字</b>にならない',
          // 日本時間では 11 月 1 日
          createdAt: '2026-10-31T15:30:00Z',
          postsCount: 12,
          followingCount: 8,
          followersCount: 15,
          followsMe: true,
        }),
      },
      [POSTS]: page([makePost({ content: '花子の投稿' })]),
    });
    renderApp('/users/hanako');

    const profile = await region();
    expect(within(profile).getByRole('heading', { name: '佐藤花子' })).toBeInTheDocument();
    expect(profile).toHaveTextContent('@hanako');
    expect(profile).toHaveTextContent('フォローされています');
    expect(within(profile).getByText('<b>太字</b>にならない')).toBeInTheDocument();
    expect(profile).toHaveTextContent('2026年11月から利用しています');
    expect(profile).toHaveTextContent('投稿 12件');
    expect(profile).toHaveTextContent('8 フォロー中');
    expect(profile).toHaveTextContent('15 フォロワー');
    expect(await screen.findByText('花子の投稿')).toBeInTheDocument();
  });

  it('投稿が無ければ「まだ投稿がありません」、フォローされていなければ表示しない', async () => {
    stubApi({ ...AUTH, [USER]: { status: 200, body: makeProfile() }, [POSTS]: page([]) });
    renderApp('/users/hanako');

    expect(await screen.findByText('まだ投稿がありません')).toBeInTheDocument();
    expect(screen.queryByText('フォローされています')).not.toBeInTheDocument();
  });

  it('存在しないユーザーでは「このユーザーは存在しません」と表示する', async () => {
    stubApi({ ...AUTH, [USER]: { status: 404 }, [POSTS]: { status: 404 } });
    renderApp('/users/hanako');

    expect(await screen.findByText('このユーザーは存在しません')).toBeInTheDocument();
  });

  it('読み込みに失敗したら [再読み込み] で読み込み直す', async () => {
    const user = userEvent.setup();
    let fail = true;
    stubApi({
      ...AUTH,
      [USER]: () => (fail ? { status: 500 } : { status: 200, body: makeProfile() }),
      [POSTS]: () => (fail ? { status: 500 } : page([makePost({ content: '読めた' })])),
    });
    renderApp('/users/hanako');

    expect(await screen.findByText('プロフィールを読み込めませんでした。')).toBeInTheDocument();
    fail = false;
    await user.click(screen.getByRole('button', { name: '再読み込み' }));

    expect(await region()).toBeInTheDocument();
    expect(await screen.findByText('読めた')).toBeInTheDocument();
  });

  it('末尾までスクロールすると続きを読み込む', async () => {
    stubApi({
      ...AUTH,
      [USER]: { status: 200, body: makeProfile() },
      [POSTS]: page([makePost({ content: '新しい投稿' })], 'c1'),
      [`${POSTS}?before=c1`]: page([makePost({ content: '古い投稿' })]),
    });
    renderApp('/users/hanako');
    await screen.findByText('新しい投稿');

    await reachEnd();

    expect(await screen.findByText('古い投稿')).toBeInTheDocument();
    await waitFor(() => expect(isWatchingEnd()).toBe(false));
  });
});

describe('ProfilePage 移動', () => {
  it('タイムラインの投稿者の名前から開き、ヘッダーの自分の名前で自分のプロフィールに切り替わる', async () => {
    const user = userEvent.setup();
    stubApi({
      ...AUTH,
      'GET /api/posts': page([makePost()]),
      [USER]: { status: 200, body: makeProfile() },
      [POSTS]: page([makePost({ content: '花子の投稿' })]),
      'GET /api/users/taro': { status: 200, body: makeProfile({ ...ME, me: true }) },
      'GET /api/users/taro/posts': page([makePost({ content: '太郎の投稿', author: ME })]),
    });
    renderApp('/');

    await user.click(await screen.findByRole('link', { name: '佐藤花子 @hanako' }));
    expect(await screen.findByText('花子の投稿')).toBeInTheDocument();

    const header = screen.getByRole('banner');
    await user.click(within(header).getByRole('link', { name: '山田太郎 @taro' }));
    expect(await screen.findByText('太郎の投稿')).toBeInTheDocument();
    expect(screen.queryByText('花子の投稿')).not.toBeInTheDocument();
  });

  it('自分の投稿を削除すると一覧から消え、投稿数が 1 減る', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    stubApi({
      ...AUTH,
      'GET /api/users/taro': {
        status: 200,
        body: makeProfile({ ...ME, me: true, postsCount: 2 }),
      },
      'GET /api/users/taro/posts': page([
        makePost({ id: 5, content: '消す投稿', author: ME, mine: true }),
      ]),
      'DELETE /api/posts/5': { status: 204 },
    });
    renderApp('/users/taro');

    await user.click(await screen.findByRole('button', { name: '削除' }));

    await waitFor(() => expect(screen.queryByText('消す投稿')).not.toBeInTheDocument());
    expect(await region()).toHaveTextContent('投稿 1件');
  });
});
