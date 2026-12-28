package com.raisetimeline.backend.user;

import jakarta.validation.constraints.NotBlank;

import com.raisetimeline.backend.common.validation.CodePointLength;

/**
 * プロフィール編集の要求（API 設計書 7.3）。制約と文言は profile.md 5.。
 * 前後の空白を除いてから検証し、空の自己紹介は未設定（null）にする。
 *
 * アイコン（F-18）はまだ作っていないため、JSON で受け取る。作るときに multipart/form-data に変える。
 */
public record ProfileRequest(
		@NotBlank(message = "表示名を入力してください")
		@CodePointLength(max = 30, message = "表示名は 30 文字以内にしてください")
		String displayName,

		@CodePointLength(max = 160, message = "自己紹介は 160 文字以内にしてください")
		String bio) {

	public ProfileRequest {
		displayName = displayName == null ? null : displayName.strip();
		bio = bio == null || bio.isBlank() ? null : bio.strip();
	}

}
