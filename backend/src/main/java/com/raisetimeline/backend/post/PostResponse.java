package com.raisetimeline.backend.post;

import java.time.Instant;

/**
 * 投稿 1 件の応答（API 設計書 4.）。
 * 日時は UTC の ISO 8601（末尾が Z）で返し、画面で日本時間に直して表示する（API 設計書 2.1）。
 *
 * @param edited    本文を編集したことがあるか（post.md F-24。「（編集済み）」の表示）
 * @param likedByMe ログイン中の利用者がいいね済みか（like.md F-15）
 * @param mine      ログイン中の利用者の投稿か（[編集] [削除] を出すかどうか）
 */
public record PostResponse(
		long id,
		String content,
		Instant createdAt,
		boolean edited,
		Author author,
		long likesCount,
		long commentsCount,
		boolean likedByMe,
		boolean mine) {

	/** 投稿者。 */
	public record Author(long id, String username, String displayName) {
	}

	static PostResponse from(PostRow row, long currentUserId) {
		return new PostResponse(row.id(), row.content(), row.createdAt().toInstant(), row.edited(),
				new Author(row.userId(), row.username(), row.displayName()),
				row.likesCount(), row.commentsCount(), row.likedByMe(), row.userId() == currentUserId);
	}

}
