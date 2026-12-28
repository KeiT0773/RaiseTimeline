// フォローの API（API 設計書 8.）
import { apiFetch } from './client';

/** フォロー・解除した後の状態（API 設計書 8.1） */
export type FollowState = { followersCount: number; followedByMe: boolean };

/** フォローする（following が true）、または解除する（false）。どちらも 2 回送っても結果は変わらない */
export function setFollow(username: string, following: boolean): Promise<FollowState> {
  return apiFetch<FollowState>(`/api/users/${encodeURIComponent(username)}/follow`, {
    method: following ? 'POST' : 'DELETE',
  });
}
