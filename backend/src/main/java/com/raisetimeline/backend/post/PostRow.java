package com.raisetimeline.backend.post;

import java.time.OffsetDateTime;

/**
 * 一覧・詳細で取得する投稿 1 件分の行（resources/mapper/post/PostMapper.xml の postRow）。
 * 件数と「自分がいいね済みか」は、1 回の SQL でまとめて取る（N+1 にしない。ER図・テーブル定義 3.2）。
 */
public record PostRow(
		long id,
		long userId,
		String content,
		OffsetDateTime createdAt,
		boolean edited,
		String username,
		String displayName,
		long likesCount,
		long commentsCount,
		boolean likedByMe) {

	TimelineCursor cursor() {
		return TimelineCursor.of(createdAt, id);
	}

}
