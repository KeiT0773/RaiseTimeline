package com.raisetimeline.backend.comment;

import jakarta.validation.constraints.NotBlank;

import com.raisetimeline.backend.common.validation.CodePointLength;

/**
 * コメント作成の要求（API 設計書 6.3）。制約と文言は comment.md 5.。
 * 前後の空白を除いてから文字数を確かめ、除いた値を保存する。本文の途中の改行・空白はそのまま。
 */
public record CommentRequest(
		@NotBlank(message = "コメントを入力してください")
		@CodePointLength(max = CommentRequest.MAX_LENGTH, message = "コメントは 280 文字以内にしてください")
		String content) {

	static final int MAX_LENGTH = 280;

	public CommentRequest {
		content = content == null ? null : content.strip();
	}

}
