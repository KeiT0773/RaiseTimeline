// タイムライン・投稿の API（API 設計書 4.）
import { apiFetch } from './client';

/** 投稿 1 件（API 設計書 4.1） */
export type Post = {
  id: number;
  content: string;
  /** 投稿日時（UTC の ISO 8601） */
  createdAt: string;
  /** 本文を編集したことがあるか（「（編集済み）」の表示） */
  edited: boolean;
  author: { id: number; username: string; displayName: string };
  likesCount: number;
  commentsCount: number;
  likedByMe: boolean;
  /** ログイン中の利用者の投稿か（[編集] [削除] を出すか） */
  mine: boolean;
};

/** タイムラインの 1 ページ分（API 設計書 4.2） */
export type TimelinePage = {
  posts: Post[];
  /** 続きを取るときに before に付ける値。続きが無ければ null */
  nextCursor: string | null;
  /** このページの先頭の位置。新着の件数（after）に使う。投稿が無ければ null */
  headCursor: string | null;
};

export type Tab = 'all' | 'following';

function query(params: Record<string, string | null | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) search.set(key, value);
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

/** タイムラインを取得する。before を付けると、その位置より古い続きを返す */
export function fetchTimeline(tab: Tab, before?: string | null): Promise<TimelinePage> {
  const tabParam = tab === 'following' ? 'following' : null;
  return apiFetch<TimelinePage>(`/api/posts${query({ tab: tabParam, before })}`);
}

/** after の位置より新しい、自分以外の投稿の件数（最大 21）を取得する（API 設計書 4.3） */
export async function fetchNewPostCount(tab: Tab, after: string | null): Promise<number> {
  const tabParam = tab === 'following' ? 'following' : null;
  const res = await apiFetch<{ count: number }>(
    `/api/posts/new-count${query({ tab: tabParam, after })}`,
  );
  return res.count;
}

export function createPost(content: string): Promise<Post> {
  return apiFetch<Post>('/api/posts', { method: 'POST', body: { content } });
}

export function fetchPost(id: number): Promise<Post> {
  return apiFetch<Post>(`/api/posts/${id}`);
}

export function updatePost(id: number, content: string): Promise<Post> {
  return apiFetch<Post>(`/api/posts/${id}`, { method: 'PATCH', body: { content } });
}

export function deletePost(id: number): Promise<void> {
  return apiFetch<void>(`/api/posts/${id}`, { method: 'DELETE' });
}
