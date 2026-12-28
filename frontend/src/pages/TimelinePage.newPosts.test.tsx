import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POLL_INTERVAL_MS } from '../hooks/useNewPostCount';
import { stubApi } from '../test/fakeApi';
import { makePost, ME, page } from '../test/posts';
import { renderApp } from '../test/renderApp';

const AUTH = { 'GET /api/auth/me': { status: 200, body: ME } };

let visibility: DocumentVisibilityState = 'visible';

beforeEach(() => {
  // 問い合わせの間隔（setInterval）だけを偽の時計にする。Promise や userEvent はそのまま動かす
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  visibility = 'visible';
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => visibility,
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  setScrollY(0);
});

/** 画面のスクロール位置を決める（jsdom ではスクロールしないため） */
function setScrollY(y: number) {
  Object.defineProperty(window, 'scrollY', { configurable: true, value: y });
}

/** 問い合わせのタイマーが登録されるのを待つ。投稿が表示された直後は、まだ登録されていないことがある */
async function timerStarted() {
  await vi.waitFor(() => expect(vi.getTimerCount()).toBeGreaterThan(0));
}

/** 30 秒進める */
async function waitInterval() {
  await timerStarted();
  await act(async () => {
    vi.advanceTimersByTime(POLL_INTERVAL_MS);
  });
}

/** ブラウザのタブを裏にする・表に戻す */
async function setVisibility(state: DocumentVisibilityState) {
  visibility = state;
  await act(async () => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
}

function countCalls(fetchMock: ReturnType<typeof stubApi>) {
  return fetchMock.mock.calls.filter(([url]) => String(url).startsWith('/api/posts/new-count'))
    .length;
}

const FIRST = makePost({ id: 1, content: '最初からある投稿' });

describe('TimelinePage 新着のお知らせ（F-25）', () => {
  it('30 秒ごとに先頭より新しい投稿の件数を調べ、押すまで一覧を変えない', async () => {
    const fetchMock = stubApi({
      ...AUTH,
      'GET /api/posts': page([FIRST]),
      'GET /api/posts/new-count?after=head-1': { status: 200, body: { count: 3 } },
    });
    renderApp('/');
    await screen.findByText('最初からある投稿');
    expect(countCalls(fetchMock)).toBe(0);

    await waitInterval();

    expect(
      await screen.findByRole('button', { name: '↑ 新しい投稿 3 件を表示' }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('article')).toHaveLength(1);
  });

  it('[新しい投稿 N 件を表示] を押すと最新を取り直し、ボタンを消す', async () => {
    const user = userEvent.setup();
    let latest = false;
    stubApi({
      ...AUTH,
      'GET /api/posts': () =>
        latest ? page([makePost({ id: 2, content: '新しい投稿' }), FIRST]) : page([FIRST]),
      'GET /api/posts/new-count?after=head-1': { status: 200, body: { count: 1 } },
      'GET /api/posts/new-count?after=head-2': { status: 200, body: { count: 0 } },
    });
    renderApp('/');
    await screen.findByText('最初からある投稿');
    await waitInterval();

    latest = true;
    await user.click(await screen.findByRole('button', { name: '↑ 新しい投稿 1 件を表示' }));

    expect(await screen.findByText('新しい投稿')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /新しい投稿 .* を表示/ })).not.toBeInTheDocument();
  });

  it('下までスクロールしていたら、なめらかに先頭まで戻りきってから最新を取り直す', async () => {
    const user = userEvent.setup();
    const scrollTo = vi.fn();
    window.scrollTo = scrollTo;
    setScrollY(1200);
    let latest = false;
    stubApi({
      ...AUTH,
      'GET /api/posts': () =>
        latest ? page([makePost({ id: 2, content: '新しい投稿' }), FIRST]) : page([FIRST]),
      'GET /api/posts/new-count?after=head-1': { status: 200, body: { count: 1 } },
    });
    renderApp('/');
    await screen.findByText('最初からある投稿');
    await waitInterval();
    latest = true;

    await user.click(await screen.findByRole('button', { name: '↑ 新しい投稿 1 件を表示' }));

    // 戻っている間は、お知らせを消し、一覧はまだ入れ替えない
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
    expect(screen.queryByRole('button', { name: /新しい投稿 .* を表示/ })).not.toBeInTheDocument();
    expect(screen.queryByText('新しい投稿')).not.toBeInTheDocument();

    // 先頭まで戻りきったら取り直す
    setScrollY(0);
    await act(async () => {
      window.dispatchEvent(new Event('scrollend'));
    });
    expect(await screen.findByText('新しい投稿')).toBeInTheDocument();
  });

  it('動きを減らす設定では、なめらかにせずに先頭へ戻る', async () => {
    const user = userEvent.setup();
    const scrollTo = vi.fn();
    window.scrollTo = scrollTo;
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
    }));
    setScrollY(1200);
    stubApi({
      ...AUTH,
      'GET /api/posts': page([FIRST]),
      'GET /api/posts/new-count?after=head-1': { status: 200, body: { count: 1 } },
    });
    renderApp('/');
    await screen.findByText('最初からある投稿');
    await waitInterval();

    await user.click(await screen.findByRole('button', { name: '↑ 新しい投稿 1 件を表示' }));

    expect(scrollTo).toHaveBeenCalledWith({ top: 0 });
    expect(scrollTo).not.toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
  });

  it('お知らせは共通ヘッダーの中の差し込み口に出し、読み上げの枠に入れる', async () => {
    stubApi({
      ...AUTH,
      'GET /api/posts': page([FIRST]),
      'GET /api/posts/new-count?after=head-1': { status: 200, body: { count: 1 } },
    });
    renderApp('/');
    await screen.findByText('最初からある投稿');
    await waitInterval();

    const notice = await screen.findByRole('button', { name: '↑ 新しい投稿 1 件を表示' });
    expect(notice.closest('header')).not.toBeNull();
    expect(notice.closest('[role="status"]')).not.toBeNull();
  });

  it('[×] で消すと、一覧は変えずにお知らせだけを消し、件数が同じ間は出さない', async () => {
    const user = userEvent.setup();
    const fetchMock = stubApi({
      ...AUTH,
      'GET /api/posts': page([FIRST]),
      'GET /api/posts/new-count?after=head-1': { status: 200, body: { count: 3 } },
    });
    renderApp('/');
    await screen.findByText('最初からある投稿');
    await waitInterval();
    await screen.findByRole('button', { name: '↑ 新しい投稿 3 件を表示' });

    await user.click(screen.getByRole('button', { name: 'お知らせを閉じる' }));

    expect(screen.queryByRole('button', { name: /新しい投稿 .* を表示/ })).not.toBeInTheDocument();
    expect(screen.getAllByRole('article')).toHaveLength(1);

    await waitInterval();

    expect(countCalls(fetchMock)).toBe(2);
    expect(screen.queryByRole('button', { name: /新しい投稿 .* を表示/ })).not.toBeInTheDocument();
  });

  it('[×] で消したあと、件数が増えたらもう一度出す', async () => {
    const user = userEvent.setup();
    let count = 3;
    stubApi({
      ...AUTH,
      'GET /api/posts': page([FIRST]),
      'GET /api/posts/new-count?after=head-1': () => ({ status: 200, body: { count } }),
    });
    renderApp('/');
    await screen.findByText('最初からある投稿');
    await waitInterval();
    await user.click(await screen.findByRole('button', { name: 'お知らせを閉じる' }));

    count = 4;
    await waitInterval();

    expect(
      await screen.findByRole('button', { name: '↑ 新しい投稿 4 件を表示' }),
    ).toBeInTheDocument();
  });

  it('21 件以上は「20 件以上」と表示する', async () => {
    stubApi({
      ...AUTH,
      'GET /api/posts': page([FIRST]),
      'GET /api/posts/new-count?after=head-1': { status: 200, body: { count: 21 } },
    });
    renderApp('/');
    await screen.findByText('最初からある投稿');

    await waitInterval();

    expect(
      await screen.findByRole('button', { name: '↑ 新しい投稿 20 件以上を表示' }),
    ).toBeInTheDocument();
  });

  it('新しい投稿が無いときはボタンを出さない', async () => {
    const fetchMock = stubApi({
      ...AUTH,
      'GET /api/posts': page([FIRST]),
      'GET /api/posts/new-count?after=head-1': { status: 200, body: { count: 0 } },
    });
    renderApp('/');
    await screen.findByText('最初からある投稿');

    await waitInterval();

    expect(countCalls(fetchMock)).toBe(1);
    expect(screen.queryByRole('button', { name: /新しい投稿 .* を表示/ })).not.toBeInTheDocument();
  });

  it('「フォロー中」では、そのタブの件数を調べる', async () => {
    const fetchMock = stubApi({
      ...AUTH,
      'GET /api/posts?tab=following': page([FIRST]),
      'GET /api/posts/new-count?tab=following&after=head-1': { status: 200, body: { count: 2 } },
    });
    renderApp('/?tab=following');
    await screen.findByText('最初からある投稿');

    await waitInterval();

    expect(
      await screen.findByRole('button', { name: '↑ 新しい投稿 2 件を表示' }),
    ).toBeInTheDocument();
    expect(countCalls(fetchMock)).toBe(1);
  });

  it('タブが裏にある間は問い合わせず、表に戻ったらすぐ問い合わせる', async () => {
    const fetchMock = stubApi({
      ...AUTH,
      'GET /api/posts': page([FIRST]),
      'GET /api/posts/new-count?after=head-1': { status: 200, body: { count: 1 } },
    });
    renderApp('/');
    await screen.findByText('最初からある投稿');

    await setVisibility('hidden');
    await waitInterval();
    await waitInterval();
    expect(countCalls(fetchMock)).toBe(0);

    await setVisibility('visible');
    expect(
      await screen.findByRole('button', { name: '↑ 新しい投稿 1 件を表示' }),
    ).toBeInTheDocument();
    expect(countCalls(fetchMock)).toBe(1);
  });

  it('問い合わせに失敗しても何も表示しない', async () => {
    stubApi({
      ...AUTH,
      'GET /api/posts': page([FIRST]),
      'GET /api/posts/new-count?after=head-1': { status: 500 },
    });
    renderApp('/');
    await screen.findByText('最初からある投稿');

    await waitInterval();

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /新しい投稿 .* を表示/ })).not.toBeInTheDocument();
  });

  it('[×] で消したあとタブを往復したら、件数が前より少なくてもお知らせを出す', async () => {
    const user = userEvent.setup();
    let count = 3;
    stubApi({
      ...AUTH,
      'GET /api/posts': page([FIRST]),
      'GET /api/posts?tab=following': page([]),
      'GET /api/posts/new-count?after=head-1': () => ({ status: 200, body: { count } }),
    });
    renderApp('/');
    await screen.findByText('最初からある投稿');
    await waitInterval();
    await user.click(await screen.findByRole('button', { name: 'お知らせを閉じる' }));

    await user.click(screen.getByRole('link', { name: 'フォロー中' }));
    await screen.findByText('フォロー中のユーザーの投稿はまだありません。');
    await user.click(screen.getByRole('link', { name: 'すべて' }));
    await screen.findByText('最初からある投稿');
    count = 1;
    await waitInterval();

    expect(
      await screen.findByRole('button', { name: '↑ 新しい投稿 1 件を表示' }),
    ).toBeInTheDocument();
  });

  it('投稿詳細に移ったら問い合わせをやめる', async () => {
    const user = userEvent.setup();
    const fetchMock = stubApi({
      ...AUTH,
      'GET /api/posts': page([FIRST]),
      'GET /api/posts/1': { status: 200, body: FIRST },
      'GET /api/posts/new-count?after=head-1': { status: 200, body: { count: 0 } },
    });
    renderApp('/');
    await screen.findByText('最初からある投稿');
    await timerStarted();
    await user.click(screen.getByText('最初からある投稿'));
    await screen.findByRole('button', { name: '← 戻る' });

    // タイマーが片付いていて、30 秒進めても問い合わせない
    await vi.waitFor(() => expect(vi.getTimerCount()).toBe(0));
    vi.advanceTimersByTime(POLL_INTERVAL_MS);
    expect(countCalls(fetchMock)).toBe(0);
  });
});
