package com.raisetimeline.backend.post;

import java.util.List;

/**
 * タイムラインの 1 ページ分（API 設計書 4.2）。
 *
 * @param posts      新しい順の投稿（最大 20 件）
 * @param nextCursor 続きを取るときに before に付ける値。続きが無ければ null
 * @param headCursor このページの先頭の投稿の位置。新着の件数（after）に使う。投稿が無ければ null
 */
public record TimelineResponse(List<PostResponse> posts, String nextCursor, String headCursor) {
}
