// コメントの API（API 設計書 6.）
import { apiFetch } from './client';

/** コメント 1 件（API 設計書 6.1） */
export type Comment = {
  id: number;
  content: string;
  /** コメントした日時（UTC の ISO 8601） */
  createdAt: string;
  author: { id: number; username: string; displayName: string };
  /** ログイン中の利用者のコメントか（[削除] を出すか） */
  mine: boolean;
};

/** 投稿のコメントを古い順に全件取得する */
export function fetchComments(postId: number): Promise<Comment[]> {
  return apiFetch<Comment[]>(`/api/posts/${postId}/comments`);
}

export function createComment(postId: number, content: string): Promise<Comment> {
  return apiFetch<Comment>(`/api/posts/${postId}/comments`, { method: 'POST', body: { content } });
}

export function deleteComment(id: number): Promise<void> {
  return apiFetch<void>(`/api/comments/${id}`, { method: 'DELETE' });
}
