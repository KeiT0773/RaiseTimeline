package com.raisetimeline.backend.common;

/**
 * 対象が存在しない（404）。detail には画面にそのまま表示できる文言を入れる（API 設計書 2.4）。
 */
public class NotFoundException extends RuntimeException {

	public NotFoundException(String detail) {
		super(detail);
	}

}
