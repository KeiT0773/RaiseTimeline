package com.raisetimeline.backend.post;

import jakarta.validation.constraints.NotBlank;

import com.raisetimeline.backend.common.validation.CodePointLength;

/**
 * 投稿の作成・本文の編集の要求（API 設計書 4.4・4.6）。制約と文言は post.md 5.。
 * 前後の空白を除いてから文字数を確かめ、除いた値を保存する（要件定義書 10.）。本文の途中の改行・空白はそのまま。
 *
 * 画像添付（F-17）はまだ作っていないため、本文は必須にしている。
 * 画像添付を作るときに「画像が無いときだけ必須」に変える。
 */
public record PostRequest(
		@NotBlank(message = PostRequest.POST_REQUIRED)
		@CodePointLength(max = PostRequest.MAX_LENGTH, message = "本文は 280 文字以内にしてください")
		String content) {

	static final int MAX_LENGTH = 280;
	static final String POST_REQUIRED = "本文を入力するか、画像を添付してください";

	public PostRequest {
		content = content == null ? null : content.strip();
	}

}
