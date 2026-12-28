package com.raisetimeline.backend.follow;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * フォローの API（API 設計書 8.）。ログインが必要（未ログインは Spring Security が 401 を返す）。
 */
@RestController
@RequestMapping("/api/users/{username}/follow")
public class FollowController {

	private final FollowService followService;

	public FollowController(FollowService followService) {
		this.followService = followService;
	}

	/** フォローする（F-19）。 */
	@PostMapping
	public FollowResponse follow(@AuthenticationPrincipal Jwt jwt, @PathVariable String username) {
		return followService.follow(userId(jwt), username);
	}

	/** フォローを解除する（F-19）。 */
	@DeleteMapping
	public FollowResponse unfollow(@AuthenticationPrincipal Jwt jwt, @PathVariable String username) {
		return followService.unfollow(userId(jwt), username);
	}

	private static long userId(Jwt jwt) {
		return Long.parseLong(jwt.getSubject());
	}

}
