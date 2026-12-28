package com.raisetimeline.backend.user;

import java.time.Instant;

/**
 * プロフィールの応答（API 設計書 7.1）。誰でも見られるため、メールアドレスは含めない。
 *
 * @param bio            自己紹介。未設定なら null
 * @param createdAt      登録日時（UTC）
 * @param followingCount このユーザーがフォローしている人数
 * @param followersCount このユーザーをフォローしている人数
 * @param followedByMe   ログイン中の利用者がこのユーザーをフォローしているか
 * @param followsMe      このユーザーがログイン中の利用者をフォローしているか（「フォローされています」）
 * @param me             ログイン中の利用者自身か
 */
public record ProfileResponse(
		long id,
		String username,
		String displayName,
		String bio,
		Instant createdAt,
		long postsCount,
		long followingCount,
		long followersCount,
		boolean followedByMe,
		boolean followsMe,
		boolean me) {

	static ProfileResponse from(ProfileRow row, long currentUserId) {
		return new ProfileResponse(row.id(), row.username(), row.displayName(), row.bio(), row.createdAt().toInstant(),
				row.postsCount(), row.followingCount(), row.followersCount(), row.followedByMe(), row.followsMe(),
				row.id() == currentUserId);
	}

}
