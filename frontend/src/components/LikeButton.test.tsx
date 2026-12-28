import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { jsonResponse, stubApi } from '../test/fakeApi';
import { makePost, ME, page } from '../test/posts';
import { renderApp } from '../test/renderApp';

const AUTH = { 'GET /api/auth/me': { status: 200, body: ME } };
const LIKE = 'POST /api/posts/5/like';
const UNLIKE = 'DELETE /api/posts/5/like';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** いいねの要求だけ、answer() を呼ぶまで応答を返さないようにする */
function holdLike(fetchMock: ReturnType<typeof stubApi>) {
  const original = fetchMock.getMockImplementation()!;
  let answer: (response: Response) => void = () => {};
  fetchMock.mockImplementation((input, init) =>
    String(input).endsWith('/like')
      ? new Promise<Response>((resolve) => (answer = resolve))
      : original(input, init),
  );
  return (status: number, body?: unknown) => answer(jsonResponse({ status, body }));
}

describe('いいね（F-14・F-15）', () => {
  it('押すとすぐに塗りつぶして件数を増やし、応答を待つ間は押せない', async () => {
    const user = userEvent.setup();
    const fetchMock = stubApi({
      ...AUTH,
      'GET /api/posts': page([makePost({ id: 5, likesCount: 2 })]),
    });
    const answer = holdLike(fetchMock);
    renderApp('/');

    const button = await screen.findByRole('button', { name: 'いいね（2 件）' });
    expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(button).toHaveTextContent('♡');
    await user.click(button);

    expect(button).toHaveAccessibleName('いいねを取り消す（3 件）');
    expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(button).toHaveTextContent('♥');
    expect(button).toBeDisabled();

    // 他の人のいいねも含む、サーバーの最新の件数に合わせる
    answer(200, { likesCount: 4, likedByMe: true });
    await waitFor(() => expect(button).toBeEnabled());
    expect(button).toHaveAccessibleName('いいねを取り消す（4 件）');
    // 投稿詳細へは移らない
    expect(screen.queryByRole('button', { name: '← 戻る' })).not.toBeInTheDocument();
  });

  it('いいね済みの投稿で押すと取り消す', async () => {
    const user = userEvent.setup();
    const fetchMock = stubApi({
      ...AUTH,
      'GET /api/posts/5': {
        status: 200,
        body: makePost({ id: 5, likesCount: 1, likedByMe: true }),
      },
      'GET /api/posts/5/comments': { status: 200, body: [] },
      [UNLIKE]: { status: 200, body: { likesCount: 0, likedByMe: false } },
    });
    renderApp('/posts/5');

    await user.click(await screen.findByRole('button', { name: 'いいねを取り消す（1 件）' }));

    const button = await screen.findByRole('button', { name: 'いいね（0 件）' });
    await waitFor(() => expect(button).toBeEnabled());
    expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(true);
  });

  it('失敗したら押す前の状態に戻し「いいねできませんでした。」と表示する', async () => {
    const user = userEvent.setup();
    stubApi({
      ...AUTH,
      'GET /api/posts': page([makePost({ id: 5, likesCount: 2 })]),
      [LIKE]: { status: 500 },
    });
    renderApp('/');

    await user.click(await screen.findByRole('button', { name: 'いいね（2 件）' }));

    expect(await screen.findByText('いいねできませんでした。')).toBeInTheDocument();
    const button = screen.getByRole('button', { name: 'いいね（2 件）' });
    expect(button).toBeEnabled();
    expect(button).toHaveAttribute('aria-pressed', 'false');
  });

  it('投稿が削除されていたら知らせて一覧から消す', async () => {
    const user = userEvent.setup();
    stubApi({
      ...AUTH,
      'GET /api/posts': page([makePost({ id: 5, content: '消えた投稿' })]),
      [LIKE]: { status: 404, body: { detail: 'この投稿は存在しないか、削除されました' } },
    });
    renderApp('/');

    await user.click(await screen.findByRole('button', { name: 'いいね（0 件）' }));

    expect(await screen.findByText('この投稿は削除されました。')).toBeInTheDocument();
    expect(screen.queryByText('消えた投稿')).not.toBeInTheDocument();
  });

  it('応答を待つ間に編集を保存しても、編集した本文が残る', async () => {
    const user = userEvent.setup();
    const post = makePost({ id: 5, content: '前の本文', author: ME, mine: true });
    const fetchMock = stubApi({
      ...AUTH,
      'GET /api/posts': page([post]),
      'PATCH /api/posts/5': { status: 200, body: { ...post, content: '後の本文', edited: true } },
    });
    const answer = holdLike(fetchMock);
    renderApp('/');

    await user.click(await screen.findByRole('button', { name: 'いいね（0 件）' }));
    await user.click(screen.getByRole('button', { name: '編集' }));
    const editor = screen.getByRole('textbox', { name: '投稿の本文を編集' });
    await user.clear(editor);
    await user.type(editor, '後の本文');
    await user.click(screen.getByRole('button', { name: '保存' }));
    await screen.findByText('後の本文');
    answer(200, { likesCount: 1, likedByMe: true });

    const button = screen.getByRole('button', { name: 'いいねを取り消す（1 件）' });
    await waitFor(() => expect(button).toBeEnabled());
    expect(screen.getByText('後の本文')).toBeInTheDocument();
  });
});
