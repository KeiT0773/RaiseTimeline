package com.raisetimeline.backend.post;

import java.net.URI;

import jakarta.validation.Valid;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * タイムライン・投稿の API（API 設計書 4.）。ログインが必要（未ログインは Spring Security が 401 を返す）。
 * ログイン中の利用者は、アクセストークン（JWT）の sub（ユーザー ID）で判定する。
 */
@RestController
@RequestMapping("/api/posts")
public class PostController {

	private static final String FOLLOWING = "following";

	private final PostService postService;

	public PostController(PostService postService) {
		this.postService = postService;
	}

	/** タイムライン（F-05, F-06, F-21）。tab が following 以外なら「すべて」として扱う（timeline.md 5.）。 */
	@GetMapping
	public TimelineResponse timeline(@AuthenticationPrincipal Jwt jwt,
			@RequestParam(required = false) String tab, @RequestParam(required = false) String before) {
		return postService.timeline(userId(jwt), FOLLOWING.equals(tab), TimelineCursor.parse(before));
	}

	/** 新着の件数（F-25）。 */
	@GetMapping("/new-count")
	public NewPostCountResponse newCount(@AuthenticationPrincipal Jwt jwt,
			@RequestParam(required = false) String tab, @RequestParam(required = false) String after) {
		return postService.countNewer(userId(jwt), FOLLOWING.equals(tab), TimelineCursor.parse(after));
	}

	/** 投稿作成（F-08）。 */
	@PostMapping
	public ResponseEntity<PostResponse> create(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody PostRequest request) {
		PostResponse post = postService.create(userId(jwt), request);
		return ResponseEntity.created(URI.create("/api/posts/" + post.id())).body(post);
	}

	/** 投稿詳細（F-09）。 */
	@GetMapping("/{id}")
	public PostResponse find(@AuthenticationPrincipal Jwt jwt, @PathVariable long id) {
		return postService.find(userId(jwt), id);
	}

	/** 本文の編集（F-24）。 */
	@PatchMapping("/{id}")
	public PostResponse update(@AuthenticationPrincipal Jwt jwt, @PathVariable long id,
			@Valid @RequestBody PostRequest request) {
		return postService.update(userId(jwt), id, request);
	}

	/** 投稿削除（F-10）。 */
	@DeleteMapping("/{id}")
	public ResponseEntity<Void> delete(@AuthenticationPrincipal Jwt jwt, @PathVariable long id) {
		postService.delete(userId(jwt), id);
		return ResponseEntity.noContent().build();
	}

	private static long userId(Jwt jwt) {
		return Long.parseLong(jwt.getSubject());
	}

}
