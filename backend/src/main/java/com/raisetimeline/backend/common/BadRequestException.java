package com.raisetimeline.backend.common;

/**
 * 要求の値が正しくない（400）。項目ごとのエラー（errors）を付けない場合に使う。
 * detail には画面にそのまま表示できる文言を入れる（API 設計書 2.4）。
 */
public class BadRequestException extends RuntimeException {

	public BadRequestException(String detail) {
		super(detail);
	}

}
