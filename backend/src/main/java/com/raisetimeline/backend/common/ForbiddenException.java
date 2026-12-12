package com.raisetimeline.backend.common;

/**
 * 他人のデータを変更しようとした（403）。detail には画面にそのまま表示できる文言を入れる（API 設計書 2.4）。
 * 画面ではボタンを出さないが、API を直接呼ばれた場合に備えてサーバー側でも拒否する（要件定義書 9.）。
 */
public class ForbiddenException extends RuntimeException {

	public ForbiddenException(String detail) {
		super(detail);
	}

}
