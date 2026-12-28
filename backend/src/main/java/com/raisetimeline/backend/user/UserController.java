package com.raisetimeline.backend.user;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.raisetimeline.backend.post.TimelineCursor;
import com.raisetimeline.backend.post.TimelineResponse;

/**
 * プロフィールの API（API 設計書 7.）。ログインが必要（未ログインは Spring Security が 401 を返す）。
 */
@RestController
@RequestMapping("/api/users/{username}")
public class UserController {

	private final UserService userService;

	public UserController(UserService userService) {
		this.userService = userService;
	}

	/** プロフィール（F-16, F-20）。 */
	@GetMapping
	public ProfileResponse profile(@AuthenticationPrincipal Jwt jwt, @PathVariable String username) {
		return userService.profile(userId(jwt), username);
	}

	/** プロフィールの投稿一覧（F-16）。 */
	@GetMapping("/posts")
	public TimelineResponse posts(@AuthenticationPrincipal Jwt jwt, @PathVariable String username,
			@RequestParam(required = false) String before) {
		return userService.posts(userId(jwt), username, TimelineCursor.parse(before));
	}

	private static long userId(Jwt jwt) {
		return Long.parseLong(jwt.getSubject());
	}

}
