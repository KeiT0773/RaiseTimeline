package com.raisetimeline.backend.comment;

import java.time.Instant;

/**
 * コメント 1 件の応答（API 設計書 6.1）。日時は UTC の ISO 8601 で返す。
 *
 * @param mine ログイン中の利用者のコメントか（[削除] を出すかどうか）
 */
public record CommentResponse(long id, String content, Instant createdAt, Author author, boolean mine) {

	/** コメントした人。 */
	public record Author(long id, String username, String displayName) {
	}

	static CommentResponse from(CommentRow row, long currentUserId) {
		return new CommentResponse(row.id(), row.content(), row.createdAt().toInstant(),
				new Author(row.userId(), row.username(), row.displayName()), row.userId() == currentUserId);
	}

}
