import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { stubApi } from '../test/fakeApi';
import { makeProfile, ME, page } from '../test/posts';
import { renderApp } from '../test/renderApp';

const SAVE = 'PATCH /api/me/profile';
const MINE = makeProfile({ ...ME, me: true, bio: '前の自己紹介' });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function stubMine(handlers: Parameters<typeof stubApi>[0] = {}) {
  return stubApi({
    'GET /api/auth/me': { status: 200, body: ME },
    'GET /api/users/taro': { status: 200, body: MINE },
    'GET /api/users/taro/posts': page([]),
    ...handlers,
  });
}

const nameBox = () => screen.findByRole('textbox', { name: '表示名' });
const bioBox = () => screen.findByRole('textbox', { name: '自己紹介' });
const saveButton = () => screen.getByRole('button', { name: '保存する' });

describe('ProfileEditPage（F-18）', () => {
  it('自分のプロフィールから開き、保存するとプロフィールとヘッダーの表示名が変わる', async () => {
    const user = userEvent.setup();
    const saved = { ...MINE, displayName: 'たろう', bio: '前の自己紹介！' };
    let current = MINE;
    const fetchMock = stubMine({
      'GET /api/users/taro': () => ({ status: 200, body: current }),
      [SAVE]: () => {
        current = saved;
        return { status: 200, body: saved };
      },
    });
    renderApp('/users/taro');
    await user.click(await screen.findByRole('link', { name: 'プロフィールを編集' }));

    const name = await nameBox();
    expect(name).toHaveValue('山田太郎');
    expect(screen.getByText('@taro（変更できません）')).toBeInTheDocument();
    await user.clear(name);
    await user.type(name, 'たろう');
    await user.type(await bioBox(), '！');
    expect(screen.getByText('残り 153')).toBeInTheDocument();
    await user.click(saveButton());

    expect(await screen.findByText('プロフィールを更新しました')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'たろう' })).toBeInTheDocument();
    expect(screen.getByText('前の自己紹介！')).toBeInTheDocument();
    expect(within(screen.getByRole('banner')).getByText('たろう')).toBeInTheDocument();
    const call = fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH');
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({
      displayName: 'たろう',
      bio: '前の自己紹介！',
    });
  });

  it('入力エラーは該当する欄の下に出し、入力した内容を残す', async () => {
    const user = userEvent.setup();
    stubMine({
      [SAVE]: {
        status: 400,
        body: { errors: [{ field: 'displayName', message: '表示名を入力してください' }] },
      },
    });
    renderApp('/settings/profile');
    const name = await nameBox();
    const bio = await bioBox();
    await user.clear(name);
    await user.type(bio, 'を変更');
    await user.click(saveButton());

    expect(await screen.findByText('表示名を入力してください')).toBeInTheDocument();
    expect(name).toHaveAccessibleDescription('表示名を入力してください');
    expect(name).toHaveFocus();
    expect(bio).toHaveValue('前の自己紹介を変更');
    expect(screen.queryByText('保存できませんでした。')).not.toBeInTheDocument();
  });

  it('保存に失敗したら文言を出し、入力した内容を残す', async () => {
    const user = userEvent.setup();
    stubMine({ [SAVE]: { status: 500 } });
    renderApp('/settings/profile');
    await user.type(await nameBox(), '2');
    await user.click(saveButton());

    expect(await screen.findByRole('alert')).toHaveTextContent('保存できませんでした。');
    expect(await nameBox()).toHaveValue('山田太郎2');
    expect(saveButton()).toBeEnabled();
  });

  it('自己紹介が 161 文字だと [保存する] を押せない', async () => {
    const user = userEvent.setup();
    stubMine();
    renderApp('/settings/profile');
    const bio = await bioBox();
    await user.clear(bio);
    await user.paste('😀'.repeat(160));
    expect(saveButton()).toBeEnabled();
    await user.paste('あ');

    expect(screen.getByText('残り -1')).toBeInTheDocument();
    expect(saveButton()).toBeDisabled();
  });

  it('[キャンセル] は保存せずに自分のプロフィールへ戻る', async () => {
    const user = userEvent.setup();
    const fetchMock = stubMine();
    renderApp('/settings/profile');
    await user.type(await nameBox(), '2');
    await user.click(screen.getByRole('link', { name: 'キャンセル' }));

    expect(await screen.findByRole('heading', { name: '山田太郎' })).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'PATCH')).toBe(false);
  });

  it('他人のプロフィールには [プロフィールを編集] を出さない', async () => {
    stubMine({
      'GET /api/users/hanako': { status: 200, body: makeProfile() },
      'GET /api/users/hanako/posts': page([]),
    });
    renderApp('/users/hanako');

    await screen.findByRole('region', { name: 'プロフィール' });
    expect(screen.queryByRole('link', { name: 'プロフィールを編集' })).not.toBeInTheDocument();
  });
});
