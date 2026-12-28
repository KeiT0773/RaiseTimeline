// プロフィールの API（API 設計書 7.）
import { apiFetch } from './client';
import type { TimelinePage } from './posts';

/** プロフィール（API 設計書 7.1） */
export type Profile = {
  id: number;
  username: string;
  displayName: string;
  /** 自己紹介。未設定なら null */
  bio: string | null;
  /** 登録日時（UTC の ISO 8601） */
  createdAt: string;
  postsCount: number;
  followingCount: number;
  followersCount: number;
  /** 自分が相手をフォローしているか */
  followedByMe: boolean;
  /** 相手が自分をフォローしているか（「フォローされています」） */
  followsMe: boolean;
  /** 自分のプロフィールか */
  me: boolean;
};

function userPath(username: string): string {
  return `/api/users/${encodeURIComponent(username)}`;
}

export function fetchProfile(username: string): Promise<Profile> {
  return apiFetch<Profile>(userPath(username));
}

/** そのユーザーの投稿を取得する。before を付けると、その位置より古い続きを返す */
export function fetchUserPosts(username: string, before?: string | null): Promise<TimelinePage> {
  const query = before ? `?before=${encodeURIComponent(before)}` : '';
  return apiFetch<TimelinePage>(`${userPath(username)}/posts${query}`);
}

/** 自分の表示名・自己紹介を更新する。bio を空にすると未設定になる */
export function updateProfile(input: { displayName: string; bio: string }): Promise<Profile> {
  return apiFetch<Profile>('/api/me/profile', { method: 'PATCH', body: input });
}
