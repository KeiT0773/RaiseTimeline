import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isWatchingEnd, reachEnd } from '../test/intersectionObserver';
import { stubApi } from '../test/fakeApi';
import { makePost, ME, page } from '../test/posts';
import { renderApp } from '../test/renderApp';

const AUTH = { 'GET /api/auth/me': { status: 200, body: ME } };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** 呼ばれた要求を「メソッド URL」の形で並べる */
function calls(fetchMock: ReturnType<typeof stubApi>) {
  return fetchMock.mock.calls.map(([url, init]) => `${init?.method ?? 'GET'} ${String(url)}`);
}

function articles() {
  return screen.queryAllByRole('article');
}

describe('TimelinePage 表示（F-05・F-07）', () => {
  it('投稿を新しい順に表示し、自分の投稿にだけ [編集] [削除] を出す', async () => {
    stubApi({
      ...AUTH,
      'GET /api/posts': page([
        makePost({ id: 2, content: '花子の投稿', likesCount: 5, commentsCount: 2 }),
        makePost({ id: 1, content: '自分の投稿', author: ME, mine: true, edited: true }),
      ]),
    });
    renderApp('/');

    expect(await screen.findByText('花子の投稿')).toBeInTheDocument();
    const [hanakoPost, myPost] = articles();
    expect(hanakoPost).toHaveTextContent('佐藤花子 @hanako');
    expect(hanakoPost).toHaveTextContent('3分前');
    expect(within(hanakoPost).getByLabelText('コメント 2 件')).toBeInTheDocument();
    expect(within(hanakoPost).getByRole('button', { name: 'いいね（5 件）' })).toBeInTheDocument();
    expect(within(hanakoPost).queryByRole('button', { name: '削除' })).not.toBeInTheDocument();
    expect(within(hanakoPost).queryByRole('button', { name: '編集' })).not.toBeInTheDocument();

    expect(within(myPost).getByRole('button', { name: '編集' })).toBeInTheDocument();
    expect(within(myPost).getByRole('button', { name: '削除' })).toBeInTheDocument();
    expect(myPost).toHaveTextContent('（編集済み）');
    expect(hanakoPost).not.toHaveTextContent('（編集済み）');
  });

  it('本文の HTML は文字としてそのまま表示する', async () => {
    stubApi({
      ...AUTH,
      'GET /api/posts': page([makePost({ content: '<script>alert(1)</script>' })]),
    });
    renderApp('/');

    expect(await screen.findByText('<script>alert(1)</script>')).toBeInTheDocument();
    expect(document.querySelector('article script')).toBeNull();
  });

  it('投稿者の名前はプロフィールへのリンクになる', async () => {
    stubApi({ ...AUTH, 'GET /api/posts': page([makePost()]) });
    renderApp('/');

    expect(await screen.findByRole('link', { name: '佐藤花子 @hanako' })).toHaveAttribute(
      'href',
      '/users/hanako',
    );
  });

  it('本文をクリックすると投稿詳細に移る', async () => {
    const user = userEvent.setup();
    const post = makePost({ id: 7, content: '詳細を見たい投稿' });
    stubApi({
      ...AUTH,
      'GET /api/posts': page([post]),
      'GET /api/posts/7': { status: 200, body: post },
    });
    renderApp('/');

    await user.click(await screen.findByText('詳細を見たい投稿'));

    expect(await screen.findByRole('button', { name: '← 戻る' })).toBeInTheDocument();
  });

  it('投稿が無いときは「まだ投稿がありません」と表示する', async () => {
    stubApi({ ...AUTH, 'GET /api/posts': page([]) });
    renderApp('/');

    expect(await screen.findByText('まだ投稿がありません')).toBeInTheDocument();
  });

  it('読み込みに失敗したら文言と [再読み込み] を出し、押すと読み込み直す', async () => {
    const user = userEvent.setup();
    let fail = true;
    stubApi({
      ...AUTH,
      'GET /api/posts': () => (fail ? { status: 500 } : page([makePost({ content: '読めた' })])),
    });
    renderApp('/');

    expect(await screen.findByText('タイムラインを読み込めませんでした。')).toBeInTheDocument();
    fail = false;
    await user.click(screen.getByRole('button', { name: '再読み込み' }));

    expect(await screen.findByText('読めた')).toBeInTheDocument();
  });
});

describe('TimelinePage タブ（F-21）', () => {
  it('「フォロー中」を押すと URL のタブで読み込み直す', async () => {
    const user = userEvent.setup();
    const fetchMock = stubApi({
      ...AUTH,
      'GET /api/posts': page([makePost({ content: 'すべての投稿' })]),
      'GET /api/posts?tab=following': page([makePost({ content: 'フォロー中の投稿' })]),
    });
    renderApp('/');
    await screen.findByText('すべての投稿');

    await user.click(screen.getByRole('link', { name: 'フォロー中' }));

    expect(await screen.findByText('フォロー中の投稿')).toBeInTheDocument();
    expect(screen.queryByText('すべての投稿')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'フォロー中' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(calls(fetchMock)).toContain('GET /api/posts?tab=following');
  });

  it('/?tab=following を開くと「フォロー中」で表示し、0 件なら案内を出す', async () => {
    stubApi({ ...AUTH, 'GET /api/posts?tab=following': page([]) });
    renderApp('/?tab=following');

    expect(
      await screen.findByText('フォロー中のユーザーの投稿はまだありません。'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'ユーザーを探す' })).toHaveAttribute('href', '/search');
  });

  it('選択中のタブを押し直すと、最新を取り直す', async () => {
    const user = userEvent.setup();
    let count = 0;
    stubApi({
      ...AUTH,
      'GET /api/posts': () => page([makePost({ content: `取得 ${++count} 回目` })]),
    });
    renderApp('/');
    await screen.findByText('取得 1 回目');

    await user.click(screen.getByRole('link', { name: 'すべて' }));

    expect(await screen.findByText('取得 2 回目')).toBeInTheDocument();
  });
});

describe('TimelinePage 無限スクロール（F-06）', () => {
  function posts(from: number, to: number) {
    const result = [];
    for (let i = from; i >= to; i--) result.push(makePost({ id: i, content: `投稿 ${i}` }));
    return result;
  }

  it('末尾までスクロールすると続きを読み込み、続きが無くなったら読み込まない', async () => {
    const fetchMock = stubApi({
      ...AUTH,
      'GET /api/posts': page(posts(45, 26), 'c1'),
      'GET /api/posts?before=c1': page(posts(25, 6), 'c2'),
      'GET /api/posts?before=c2': page(posts(5, 1)),
    });
    renderApp('/');
    await screen.findByText('投稿 45');
    expect(articles()).toHaveLength(20);

    await reachEnd();
    await screen.findByText('投稿 6');
    expect(articles()).toHaveLength(40);

    await reachEnd();
    await screen.findByText('投稿 1');
    expect(articles()).toHaveLength(45);

    // 続きが無いので、末尾まで来ても読み込まない
    await waitFor(() => expect(isWatchingEnd()).toBe(false));
    expect(calls(fetchMock).filter((call) => call.startsWith('GET /api/posts'))).toEqual([
      'GET /api/posts',
      'GET /api/posts?before=c1',
      'GET /api/posts?before=c2',
    ]);
  });

  it('続きの読み込みに失敗したら [再試行] を出し、押すと読み込み直す', async () => {
    const user = userEvent.setup();
    let fail = true;
    stubApi({
      ...AUTH,
      'GET /api/posts': page(posts(45, 26), 'c1'),
      'GET /api/posts?before=c1': () => (fail ? { status: 500 } : page(posts(25, 6))),
    });
    renderApp('/');
    await screen.findByText('投稿 45');

    await reachEnd();
    expect(await screen.findByText('読み込めませんでした。')).toBeInTheDocument();

    fail = false;
    await user.click(screen.getByRole('button', { name: '再試行' }));
    expect(await screen.findByText('投稿 6')).toBeInTheDocument();
    expect(screen.queryByText('読み込めませんでした。')).not.toBeInTheDocument();
  });
});

describe('TimelinePage 投稿作成（F-08）', () => {
  it('投稿すると先頭に出て、フォームが空になり「投稿しました」と表示する', async () => {
    const user = userEvent.setup();
    const fetchMock = stubApi({
      ...AUTH,
      'GET /api/posts': page([makePost({ content: '前からある投稿' })]),
      'POST /api/posts': {
        status: 201,
        body: makePost({ content: 'はじめまして', author: ME, mine: true }),
      },
    });
    renderApp('/');
    await screen.findByText('前からある投稿');

    const textbox = screen.getByRole('textbox', { name: '投稿の本文' });
    await user.type(textbox, 'はじめまして');
    expect(screen.getByText('残り 274')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '投稿' }));

    expect(await screen.findByText('投稿しました')).toBeInTheDocument();
    expect(articles()[0]).toHaveTextContent('はじめまして');
    expect(textbox).toHaveValue('');
    const call = fetchMock.mock.calls.find(
      ([url, init]) => url === '/api/posts' && init?.method === 'POST',
    );
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({ content: 'はじめまして' });
  });

  it('本文が空白だけのときは [投稿] を押せない', async () => {
    const user = userEvent.setup();
    stubApi({ ...AUTH, 'GET /api/posts': page([]) });
    renderApp('/');

    const button = await screen.findByRole('button', { name: '投稿' });
    expect(button).toBeDisabled();
    await user.type(screen.getByRole('textbox', { name: '投稿の本文' }), '   ');
    expect(button).toBeDisabled();
  });

  it('280 文字は投稿でき、281 文字では残り文字数が赤字になり [投稿] を押せない', async () => {
    const user = userEvent.setup();
    stubApi({ ...AUTH, 'GET /api/posts': page([]) });
    renderApp('/');
    const textbox = await screen.findByRole('textbox', { name: '投稿の本文' });

    // 絵文字も 1 文字として数える
    await user.click(textbox);
    await user.paste('😀'.repeat(280));
    expect(screen.getByText('残り 0')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '投稿' })).toBeEnabled();

    await user.paste('あ');
    expect(screen.getByText('残り -1')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '投稿' })).toBeDisabled();
  });

  it('[投稿] を素早く 2 回押しても 1 回しか送らない', async () => {
    const user = userEvent.setup();
    let resolve: () => void = () => {};
    const sent = new Promise<void>((r) => (resolve = r));
    const fetchMock = stubApi({
      ...AUTH,
      'GET /api/posts': page([]),
      'POST /api/posts': () => {
        resolve();
        return { status: 201, body: makePost({ content: '一度だけ', author: ME, mine: true }) };
      },
    });
    renderApp('/');
    await user.type(await screen.findByRole('textbox', { name: '投稿の本文' }), '一度だけ');

    const button = screen.getByRole('button', { name: '投稿' });
    await user.dblClick(button);
    await sent;

    expect(await screen.findByText('一度だけ')).toBeInTheDocument();
    expect(calls(fetchMock).filter((call) => call === 'POST /api/posts')).toHaveLength(1);
  });

  it('送信に失敗したら文言を出し、入力した本文を残す', async () => {
    const user = userEvent.setup();
    stubApi({ ...AUTH, 'GET /api/posts': page([]), 'POST /api/posts': { status: 500 } });
    renderApp('/');
    const textbox = await screen.findByRole('textbox', { name: '投稿の本文' });
    await user.type(textbox, '消えないでほしい');

    await user.click(screen.getByRole('button', { name: '投稿' }));

    expect(
      await screen.findByText('投稿できませんでした。時間をおいてもう一度お試しください。'),
    ).toBeInTheDocument();
    expect(textbox).toHaveValue('消えないでほしい');
  });
});

describe('TimelinePage 投稿編集（F-24）', () => {
  it('[編集] で入力欄に変わり、保存すると本文と「（編集済み）」が変わる', async () => {
    const user = userEvent.setup();
    const post = makePost({ id: 5, content: '誤字があります', author: ME, mine: true });
    const fetchMock = stubApi({
      ...AUTH,
      'GET /api/posts': page([post]),
      'PATCH /api/posts/5': {
        status: 200,
        body: { ...post, content: '誤字を直しました', edited: true },
      },
    });
    renderApp('/');
    await user.click(await screen.findByRole('button', { name: '編集' }));

    const editor = screen.getByRole('textbox', { name: '投稿の本文を編集' });
    expect(editor).toHaveValue('誤字があります');
    expect(editor).toHaveFocus();
    // 本文が変わっていないときは保存できない
    expect(screen.getByRole('button', { name: '保存' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: '削除' })).not.toBeInTheDocument();

    await user.clear(editor);
    await user.type(editor, '誤字を直しました');
    await user.click(screen.getByRole('button', { name: '保存' }));

    expect(await screen.findByText('誤字を直しました')).toBeInTheDocument();
    expect(articles()[0]).toHaveTextContent('（編集済み）');
    expect(screen.getByText('投稿を更新しました')).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: '投稿の本文を編集' })).not.toBeInTheDocument();
    const call = fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH');
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({ content: '誤字を直しました' });
  });

  it('Esc を押すと変更を捨てて元の表示に戻る', async () => {
    const user = userEvent.setup();
    stubApi({
      ...AUTH,
      'GET /api/posts': page([makePost({ content: '元の本文', author: ME, mine: true })]),
    });
    renderApp('/');
    await user.click(await screen.findByRole('button', { name: '編集' }));

    await user.type(screen.getByRole('textbox', { name: '投稿の本文を編集' }), '追記{Escape}');

    expect(screen.queryByRole('textbox', { name: '投稿の本文を編集' })).not.toBeInTheDocument();
    expect(screen.getByText('元の本文')).toBeInTheDocument();
  });

  it('空にすると保存できない', async () => {
    const user = userEvent.setup();
    stubApi({
      ...AUTH,
      'GET /api/posts': page([makePost({ content: '元の本文', author: ME, mine: true })]),
    });
    renderApp('/');
    await user.click(await screen.findByRole('button', { name: '編集' }));

    await user.clear(screen.getByRole('textbox', { name: '投稿の本文を編集' }));

    expect(screen.getByRole('button', { name: '保存' })).toBeDisabled();
  });

  it('保存に失敗したら文言を出し、入力を残す', async () => {
    const user = userEvent.setup();
    stubApi({
      ...AUTH,
      'GET /api/posts': page([makePost({ id: 5, content: '元の本文', author: ME, mine: true })]),
      'PATCH /api/posts/5': { status: 500 },
    });
    renderApp('/');
    await user.click(await screen.findByRole('button', { name: '編集' }));
    const editor = screen.getByRole('textbox', { name: '投稿の本文を編集' });
    await user.type(editor, '！');

    await user.click(screen.getByRole('button', { name: '保存' }));

    expect(
      await screen.findByText('保存できませんでした。時間をおいてもう一度お試しください。'),
    ).toBeInTheDocument();
    expect(editor).toHaveValue('元の本文！');
  });
});

describe('TimelinePage 投稿削除（F-10）', () => {
  it('確認ダイアログでキャンセルすると削除しない', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    const fetchMock = stubApi({
      ...AUTH,
      'GET /api/posts': page([makePost({ id: 5, content: '残す投稿', author: ME, mine: true })]),
    });
    renderApp('/');

    await user.click(await screen.findByRole('button', { name: '削除' }));

    expect(window.confirm).toHaveBeenCalledWith('この投稿を削除しますか？');
    expect(screen.getByText('残す投稿')).toBeInTheDocument();
    expect(calls(fetchMock)).not.toContain('DELETE /api/posts/5');
  });

  it('OK を押すと削除して一覧から消し、「投稿を削除しました」と表示する', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    stubApi({
      ...AUTH,
      'GET /api/posts': page([makePost({ id: 5, content: '消す投稿', author: ME, mine: true })]),
      'DELETE /api/posts/5': { status: 204 },
    });
    renderApp('/');

    await user.click(await screen.findByRole('button', { name: '削除' }));

    expect(await screen.findByText('投稿を削除しました')).toBeInTheDocument();
    expect(screen.queryByText('消す投稿')).not.toBeInTheDocument();
  });

  it('既に削除されていたら文言を出して一覧から消す', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    stubApi({
      ...AUTH,
      'GET /api/posts': page([makePost({ id: 5, content: '消えた投稿', author: ME, mine: true })]),
      'DELETE /api/posts/5': {
        status: 404,
        body: { status: 404, detail: 'この投稿は既に削除されています' },
      },
    });
    renderApp('/');

    await user.click(await screen.findByRole('button', { name: '削除' }));

    expect(await screen.findByText('この投稿は既に削除されています。')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('消えた投稿')).not.toBeInTheDocument());
  });

  it('削除に失敗したら文言を出し、投稿を残す', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    stubApi({
      ...AUTH,
      'GET /api/posts': page([makePost({ id: 5, content: '残る投稿', author: ME, mine: true })]),
      'DELETE /api/posts/5': { status: 500 },
    });
    renderApp('/');

    await user.click(await screen.findByRole('button', { name: '削除' }));

    expect(await screen.findByText('削除できませんでした。')).toBeInTheDocument();
    expect(screen.getByText('残る投稿')).toBeInTheDocument();
  });
});
