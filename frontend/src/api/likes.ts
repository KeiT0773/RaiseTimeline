// いいねの API（API 設計書 5.）
import { apiFetch } from './client';

/** いいねを付けた・外した後の状態（API 設計書 5.1） */
export type LikeState = { likesCount: number; likedByMe: boolean };

/** いいねを付ける（liked が true）、または外す（false）。どちらも 2 回送っても結果は変わらない */
export function setLike(postId: number, liked: boolean): Promise<LikeState> {
  return apiFetch<LikeState>(`/api/posts/${postId}/like`, { method: liked ? 'POST' : 'DELETE' });
}
