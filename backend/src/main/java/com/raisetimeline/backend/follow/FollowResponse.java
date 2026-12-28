package com.raisetimeline.backend.follow;

/**
 * フォロー・解除した後の状態（API 設計書 8.1）。項目名はプロフィール（ProfileResponse）と同じにする。
 *
 * @param followersCount 相手の最新のフォロワー数
 * @param followedByMe   ログイン中の利用者が相手をフォローしているか
 */
public record FollowResponse(long followersCount, boolean followedByMe) {
}
