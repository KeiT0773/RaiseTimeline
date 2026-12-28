package com.raisetimeline.backend.user;

import jakarta.validation.Valid;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 自分のプロフィールの編集の API（API 設計書 7.3）。
 * 対象は常にログイン中の利用者自身。他人のプロフィールを書き換える手段を作らないため、
 * URL にも要求の本文にも、ユーザーを指定する項目を持たせない（profile.md F-18）。
 */
@RestController
@RequestMapping("/api/me/profile")
public class MyProfileController {

	private final UserService userService;

	public MyProfileController(UserService userService) {
		this.userService = userService;
	}

	/** 表示名・自己紹介の更新（F-18）。 */
	@PatchMapping
	public ProfileResponse update(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody ProfileRequest request) {
		return userService.updateProfile(Long.parseLong(jwt.getSubject()), request);
	}

}
