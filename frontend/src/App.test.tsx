import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { stubApi, UNAUTHORIZED } from './test/fakeApi';
import { renderApp } from './test/renderApp';

const TARO = { id: 1, username: 'taro', displayName: '山田太郎' };

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('App', () => {
  it('未ログインで / を開くと、ログイン画面に移る', async () => {
    stubApi({ 'GET /api/auth/me': UNAUTHORIZED, 'POST /api/auth/refresh': UNAUTHORIZED });
    renderApp('/');

    expect(await screen.findByRole('heading', { name: 'ログイン' })).toBeInTheDocument();
  });

  it('ログイン中に /login を開くと、ログイン後の画面に移る', async () => {
    stubApi({ 'GET /api/auth/me': { status: 200, body: TARO } });
    renderApp('/login');

    expect(await screen.findByRole('heading', { name: 'ログイン成功' })).toBeInTheDocument();
    expect(screen.getByText(/山田太郎（@taro）/)).toBeInTheDocument();
  });
});
