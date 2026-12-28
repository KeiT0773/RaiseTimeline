package com.raisetimeline.backend.user;

import java.time.OffsetDateTime;

/**
 * プロフィール 1 人分の行（resources/mapper/user/UserMapper.xml の profileRow）。
 * 件数とフォローの状態は、1 回の SQL でまとめて取る（ER図・テーブル定義 3.4）。
 */
public record ProfileRow(
		long id,
		String username,
		String displayName,
		String bio,
		OffsetDateTime createdAt,
		long postsCount,
		long followingCount,
		long followersCount,
		boolean followedByMe,
		boolean followsMe) {
}
