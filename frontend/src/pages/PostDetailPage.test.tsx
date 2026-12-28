import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { stubApi } from '../test/fakeApi';
import { makePost, ME, page } from '../test/posts';
import { renderApp } from '../test/renderApp';

const AUTH = {
  'GET /api/auth/me': { status: 200, body: ME },
  // コメントは CommentSection.test.tsx で確かめるので、ここでは無しにする
  'GET /api/posts/7/comments': { status: 200, body: [] },
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('PostDetailPage（F-09）', () => {
  it('投稿日時を YYYY/MM/DD HH:mm（日本時間）で表示する', async () => {
    stubApi({
      ...AUTH,
      'GET /api/posts/7': {
        status: 200,
        body: makePost({ id: 7, content: '詳細', createdAt: '2026-11-14T01:23:00Z', edited: true }),
      },
    });
    renderApp('/posts/7');

    expect(await screen.findByText('詳細')).toBeInTheDocument();
    expect(screen.getByText('2026/11/14 10:23')).toBeInTheDocument();
    expect(screen.getByRole('article')).toHaveTextContent('（編集済み）');
  });

  it('存在しない投稿では「この投稿は存在しないか、削除されました」と表示する', async () => {
    stubApi({
      ...AUTH,
      'GET /api/posts/9': {
        status: 404,
        body: { status: 404, detail: 'この投稿は存在しないか、削除されました' },
      },
    });
    renderApp('/posts/9');

    expect(await screen.findByText('この投稿は存在しないか、削除されました')).toBeInTheDocument();
  });

  it('数字でない ID でも「この投稿は存在しないか、削除されました」と表示する', async () => {
    stubApi(AUTH);
    renderApp('/posts/abc');

    expect(await screen.findByText('この投稿は存在しないか、削除されました')).toBeInTheDocument();
  });

  it('直接開いたときは [← 戻る] でタイムラインへ移る', async () => {
    const user = userEvent.setup();
    stubApi({
      ...AUTH,
      'GET /api/posts/7': { status: 200, body: makePost({ id: 7 }) },
      'GET /api/posts': page([makePost({ content: 'タイムラインの投稿' })]),
    });
    renderApp('/posts/7');

    await user.click(await screen.findByRole('button', { name: '← 戻る' }));

    expect(await screen.findByText('タイムラインの投稿')).toBeInTheDocument();
  });

  it('自分の投稿を削除するとタイムラインへ移り「投稿を削除しました」と表示する', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    stubApi({
      ...AUTH,
      'GET /api/posts/7': { status: 200, body: makePost({ id: 7, author: ME, mine: true }) },
      'DELETE /api/posts/7': { status: 204 },
      'GET /api/posts': page([]),
    });
    renderApp('/posts/7');

    await user.click(await screen.findByRole('button', { name: '削除' }));

    expect(await screen.findByText('投稿を削除しました')).toBeInTheDocument();
    expect(await screen.findByRole('textbox', { name: '投稿の本文' })).toBeInTheDocument();
  });

  it('自分の投稿をその場で編集できる', async () => {
    const user = userEvent.setup();
    const post = makePost({ id: 7, content: '前の本文', author: ME, mine: true });
    stubApi({
      ...AUTH,
      'GET /api/posts/7': { status: 200, body: post },
      'PATCH /api/posts/7': { status: 200, body: { ...post, content: '後の本文', edited: true } },
    });
    renderApp('/posts/7');

    await user.click(await screen.findByRole('button', { name: '編集' }));
    const editor = screen.getByRole('textbox', { name: '投稿の本文を編集' });
    await user.clear(editor);
    await user.type(editor, '後の本文');
    await user.click(screen.getByRole('button', { name: '保存' }));

    expect(await screen.findByText('後の本文')).toBeInTheDocument();
    expect(screen.getByRole('article')).toHaveTextContent('（編集済み）');
  });
});
