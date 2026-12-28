// テスト用の投稿データ（API 設計書 4.1 の形）
import type { Post } from '../api/posts';
import type { Profile } from '../api/users';

export const ME = { id: 1, username: 'taro', displayName: '山田太郎' };
export const HANAKO = { id: 2, username: 'hanako', displayName: '佐藤花子' };

let nextId = 1000;

/** 投稿を 1 件作る。指定しなかった項目は他人の、3 分前の、編集していない投稿になる */
export function makePost(overrides: Partial<Post> = {}): Post {
  const id = overrides.id ?? nextId++;
  return {
    id,
    content: `投稿 ${id}`,
    createdAt: new Date(Date.now() - 3 * 60 * 1000).toISOString(),
    edited: false,
    author: HANAKO,
    likesCount: 0,
    commentsCount: 0,
    likedByMe: false,
    mine: false,
    ...overrides,
  };
}

/** プロフィールを作る。指定しなかった項目は他人（佐藤花子）の、件数がすべて 0 のものになる */
export function makeProfile(overrides: Partial<Profile> = {}): Profile {
  return {
    ...HANAKO,
    bio: null,
    createdAt: '2026-11-15T00:00:00Z',
    postsCount: 0,
    followingCount: 0,
    followersCount: 0,
    followedByMe: false,
    followsMe: false,
    me: false,
    ...overrides,
  };
}

/** タイムラインの 1 ページ分の応答 */
export function page(posts: Post[], nextCursor: string | null = null) {
  return {
    status: 200,
    body: { posts, nextCursor, headCursor: posts.length > 0 ? `head-${posts[0].id}` : null },
  };
}
