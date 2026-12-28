package com.raisetimeline.backend.like;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * いいねの API（API 設計書 5.）。ログインが必要（未ログインは Spring Security が 401 を返す）。
 */
@RestController
@RequestMapping("/api/posts/{postId}/like")
public class LikeController {

	private final LikeService likeService;

	public LikeController(LikeService likeService) {
		this.likeService = likeService;
	}

	/** いいねを付ける（F-14）。 */
	@PostMapping
	public LikeResponse like(@AuthenticationPrincipal Jwt jwt, @PathVariable long postId) {
		return likeService.like(userId(jwt), postId);
	}

	/** いいねを外す（F-14）。 */
	@DeleteMapping
	public LikeResponse unlike(@AuthenticationPrincipal Jwt jwt, @PathVariable long postId) {
		return likeService.unlike(userId(jwt), postId);
	}

	private static long userId(Jwt jwt) {
		return Long.parseLong(jwt.getSubject());
	}

}
