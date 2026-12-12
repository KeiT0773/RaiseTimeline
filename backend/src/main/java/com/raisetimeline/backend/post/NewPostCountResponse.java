package com.raisetimeline.backend.post;

/**
 * 新着の件数（API 設計書 4.3、timeline.md F-25）。
 *
 * @param count 新しい投稿の件数。画面は 20 件以上をまとめて表示するため、21 で数えるのをやめる
 */
public record NewPostCountResponse(int count) {
}
