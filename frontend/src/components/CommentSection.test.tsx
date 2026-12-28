import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Comment } from '../api/comments';
import { stubApi } from '../test/fakeApi';
import { HANAKO, makePost, ME, page } from '../test/posts';
import { renderApp } from '../test/renderApp';

const LIST = 'GET /api/posts/5/comments';
const CREATE = 'POST /api/posts/5/comments';

const scrollIntoView = vi.fn();

beforeEach(() => {
  // jsdom には scrollIntoView が無い
  scrollIntoView.mockClear();
  Element.prototype.scrollIntoView = scrollIntoView;
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function makeComment(id: number, content: string, overrides: Partial<Comment> = {}): Comment {
  const createdAt = new Date(Date.now() - 2 * 60 * 1000).toISOString();
  return { id, content, createdAt, author: HANAKO, mine: false, ...overrides };
}

/** 投稿 5 の詳細を開くための応答 */
function stubDetail(commentsCount: number, handlers: Parameters<typeof stubApi>[0]) {
  return stubApi({
    'GET /api/auth/me': { status: 200, body: ME },
    'GET /api/posts': page([makePost({ content: 'タイムラインの投稿' })]),
    'GET /api/posts/5': { status: 200, body: makePost({ id: 5, commentsCount }) },
    ...handlers,
  });
}

const MINE = makeComment(2, '自分のコメント', { author: ME, mine: true });

describe('コメント一覧（F-12）', () => {
  it('受け取った順に並べ、自分のコメントにだけ [削除] を出す', async () => {
    stubDetail(2, { [LIST]: { status: 200, body: [makeComment(1, '花子のコメント'), MINE] } });
    renderApp('/posts/5');

    const list = await screen.findByRole('list', { name: 'コメント一覧' });
    const [first, second] = within(list).getAllByRole('listitem');
    expect(first).toHaveTextContent('佐藤花子 @hanako');
    expect(first).toHaveTextContent('2分前');
    expect(first).toHaveTextContent('花子のコメント');
    expect(within(first).queryByRole('button')).not.toBeInTheDocument();
    expect(within(first).getByRole('link', { name: '佐藤花子 @hanako' })).toHaveAttribute(
      'href',
      '/users/hanako',
    );
    expect(within(second).getByRole('button', { name: 'コメントを削除' })).toBeInTheDocument();
  });

  it('0 件なら「まだコメントはありません」と表示する', async () => {
    stubDetail(0, { [LIST]: { status: 200, body: [] } });
    renderApp('/posts/5');

    expect(await screen.findByText('まだコメントはありません')).toBeInTheDocument();
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it('読み込みに失敗しても投稿は表示し、[再読み込み] で読み込み直す', async () => {
    const user = userEvent.setup();
    let fail = true;
    stubDetail(1, {
      [LIST]: () =>
        fail ? { status: 500 } : { status: 200, body: [makeComment(1, '読めたコメント')] },
    });
    renderApp('/posts/5');

    expect(await screen.findByText('コメントを読み込めませんでした。')).toBeInTheDocument();
    expect(screen.getByRole('article')).toBeInTheDocument();
    fail = false;
    await user.click(screen.getByRole('button', { name: '再読み込み' }));

    expect(await screen.findByText('読めたコメント')).toBeInTheDocument();
  });

  it('タイムラインの 💬 を押すと、投稿詳細のコメント欄までスクロールする', async () => {
    const user = userEvent.setup();
    const post = makePost({ id: 5, commentsCount: 1 });
    stubDetail(1, {
      'GET /api/posts': page([post]),
      [LIST]: { status: 200, body: [makeComment(1, '花子のコメント')] },
    });
    renderApp('/');

    await user.click(await screen.findByRole('link', { name: 'コメント 1 件' }));

    await screen.findByText('花子のコメント');
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalledTimes(1));
    expect(scrollIntoView.mock.instances[0]).toBe(
      screen.getByRole('region', { name: 'コメント欄' }),
    );
  });
});

describe('コメント作成（F-11）', () => {
  it('末尾に足し、フォームを空にして、コメント数を 1 増やす', async () => {
    const user = userEvent.setup();
    const fetchMock = stubDetail(1, {
      [LIST]: { status: 200, body: [makeComment(1, '花子のコメント')] },
      [CREATE]: { status: 201, body: MINE },
    });
    renderApp('/posts/5');
    await screen.findByText('花子のコメント');

    const textbox = screen.getByRole('textbox', { name: 'コメント' });
    const button = screen.getByRole('button', { name: 'コメント' });
    expect(button).toBeDisabled();
    await user.type(textbox, '自分のコメント');
    expect(screen.getByText('残り 273')).toBeInTheDocument();
    await user.click(button);

    expect(await screen.findByText('自分のコメント')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')[1]).toHaveTextContent('自分のコメント');
    await waitFor(() => expect(textbox).toHaveValue(''));
    expect(screen.getByRole('link', { name: 'コメント 2 件' })).toBeInTheDocument();
    const call = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST');
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({ content: '自分のコメント' });
  });

  it('空白だけ・281 文字では [コメント] を押せない', async () => {
    const user = userEvent.setup();
    stubDetail(0, { [LIST]: { status: 200, body: [] } });
    renderApp('/posts/5');
    const textbox = await screen.findByRole('textbox', { name: 'コメント' });
    const button = screen.getByRole('button', { name: 'コメント' });

    await user.type(textbox, '   ');
    expect(button).toBeDisabled();
    await user.clear(textbox);
    await user.paste('😀'.repeat(280));
    expect(button).toBeEnabled();
    await user.paste('あ');
    expect(button).toBeDisabled();
  });

  it('失敗したら文言を出し、入力した本文とコメント数を変えない', async () => {
    const user = userEvent.setup();
    stubDetail(0, { [LIST]: { status: 200, body: [] }, [CREATE]: { status: 500 } });
    renderApp('/posts/5');
    const textbox = await screen.findByRole('textbox', { name: 'コメント' });
    await user.type(textbox, '残る本文');
    await user.click(screen.getByRole('button', { name: 'コメント' }));

    expect(await screen.findByText('コメントできませんでした。')).toBeInTheDocument();
    expect(textbox).toHaveValue('残る本文');
    expect(screen.getByRole('link', { name: 'コメント 0 件' })).toBeInTheDocument();
  });

  it('投稿が削除されていたら知らせてタイムラインへ移る', async () => {
    const user = userEvent.setup();
    stubDetail(0, { [LIST]: { status: 200, body: [] }, [CREATE]: { status: 404 } });
    renderApp('/posts/5');
    await user.type(await screen.findByRole('textbox', { name: 'コメント' }), '間に合わない');
    await user.click(screen.getByRole('button', { name: 'コメント' }));

    expect(await screen.findByText('この投稿は削除されました。')).toBeInTheDocument();
    expect(await screen.findByText('タイムラインの投稿')).toBeInTheDocument();
  });
});

describe('コメント削除（F-13）', () => {
  async function openAndDelete(confirmed: boolean, status: number) {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(confirmed);
    const fetchMock = stubDetail(1, {
      [LIST]: { status: 200, body: [MINE] },
      'DELETE /api/comments/2': { status },
    });
    renderApp('/posts/5');
    await user.click(await screen.findByRole('button', { name: 'コメントを削除' }));
    expect(confirm).toHaveBeenCalledWith('このコメントを削除しますか？');
    return fetchMock;
  }

  it('一覧から消し、コメント数を 1 減らす', async () => {
    await openAndDelete(true, 204);

    expect(await screen.findByText('まだコメントはありません')).toBeInTheDocument();
    expect(screen.getByText('コメントを削除しました')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'コメント 0 件' })).toBeInTheDocument();
  });

  it('確認でキャンセルすると削除しない', async () => {
    const fetchMock = await openAndDelete(false, 204);

    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(false);
    expect(screen.getByText('自分のコメント')).toBeInTheDocument();
  });

  it('失敗したら一覧に残す', async () => {
    await openAndDelete(true, 500);

    expect(await screen.findByText('削除できませんでした。')).toBeInTheDocument();
    expect(screen.getByText('自分のコメント')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'コメントを削除' })).toBeEnabled();
  });

  it('既に削除されていたら知らせて一覧から消す', async () => {
    await openAndDelete(true, 404);

    expect(await screen.findByText('このコメントは既に削除されています。')).toBeInTheDocument();
    expect(screen.queryByText('自分のコメント')).not.toBeInTheDocument();
  });
});
