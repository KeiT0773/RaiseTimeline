package com.raisetimeline.backend.like;

/**
 * いいねを付けた・外した後の状態（API 設計書 5.1）。項目名は投稿（PostResponse）と同じにする。
 *
 * @param likesCount 最新のいいね数
 * @param likedByMe  ログイン中の利用者がいいね済みか
 */
public record LikeResponse(long likesCount, boolean likedByMe) {
}
