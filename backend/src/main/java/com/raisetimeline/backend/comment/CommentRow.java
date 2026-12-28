package com.raisetimeline.backend.comment;

import java.time.OffsetDateTime;

/** コメント 1 件分の行（resources/mapper/comment/CommentMapper.xml の commentRow）。コメントした人の情報も一緒に取る。 */
public record CommentRow(
		long id,
		long userId,
		String content,
		OffsetDateTime createdAt,
		String username,
		String displayName) {
}
