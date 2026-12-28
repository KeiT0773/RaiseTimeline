// 本文の文字数（post.md 5.）。サーバーと同じ数え方にする（API 設計書 4.4）。

/** 投稿の本文の上限（post.md 5.） */
export const POST_MAX_LENGTH = 280;
/** コメントの本文の上限（comment.md 5.） */
export const COMMENT_MAX_LENGTH = 280;
/** 自己紹介の上限（profile.md 5.） */
export const BIO_MAX_LENGTH = 160;

/**
 * 文字数を数える。前後の空白を除き、Unicode のコードポイント単位で数える（絵文字も 1 文字）。
 * String.prototype.length は UTF-16 の単位で数えるため、絵文字が 2 文字になってしまう。
 */
export function countChars(text: string): number {
  return Array.from(text.trim()).length;
}
