package com.raisetimeline.backend.post;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeParseException;

import com.raisetimeline.backend.common.BadRequestException;

/**
 * 一覧の位置を表すカーソル（ER図・テーブル定義 3.1 のキーセット方式）。
 * 並び順（created_at DESC, id DESC）の 2 つの値を、「投稿日時（ISO 8601、UTC）_投稿 ID」の文字列にして画面とやり取りする。
 * 例：{@code 2026-12-12T03:04:05.123456Z_42}。
 *
 * 投稿 ID だけを渡す方式にしないのは、その投稿が削除されていても続きを正しく取れるようにするため。
 * 画面は中身を解釈せず、受け取った文字列をそのまま次の要求に付ける。
 */
public record TimelineCursor(OffsetDateTime createdAt, long id) {

	static final String INVALID = "要求の形式が正しくありません";

	private static final char SEPARATOR = '_';

	public static TimelineCursor of(OffsetDateTime createdAt, long id) {
		return new TimelineCursor(createdAt, id);
	}

	/**
	 * 文字列から作る。null・空文字なら null（一覧の先頭から）。
	 *
	 * @throws BadRequestException 形式が正しくないとき
	 */
	public static TimelineCursor parse(String value) {
		if (value == null || value.isEmpty()) {
			return null;
		}
		int separator = value.lastIndexOf(SEPARATOR);
		if (separator <= 0) {
			throw new BadRequestException(INVALID);
		}
		try {
			Instant createdAt = Instant.parse(value.substring(0, separator));
			long id = Long.parseLong(value.substring(separator + 1));
			return new TimelineCursor(createdAt.atOffset(ZoneOffset.UTC), id);
		} catch (DateTimeParseException | NumberFormatException e) {
			throw new BadRequestException(INVALID);
		}
	}

	/** 画面に渡す文字列。 */
	public String format() {
		return createdAt.toInstant().toString() + SEPARATOR + id;
	}

}
