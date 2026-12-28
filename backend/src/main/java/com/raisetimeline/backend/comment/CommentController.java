package com.raisetimeline.backend.comment;

import java.util.List;

import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * コメントの API（API 設計書 6.）。ログインが必要（未ログインは Spring Security が 401 を返す）。
 */
@RestController
@RequestMapping("/api")
public class CommentController {

	private final CommentService commentService;

	public CommentController(CommentService commentService) {
		this.commentService = commentService;
	}

	/** コメント一覧（F-12）。 */
	@GetMapping("/posts/{postId}/comments")
	public List<CommentResponse> list(@AuthenticationPrincipal Jwt jwt, @PathVariable long postId) {
		return commentService.list(userId(jwt), postId);
	}

	/** コメント作成（F-11）。コメント 1 件を取る API は無いので、Location は付けない。 */
	@PostMapping("/posts/{postId}/comments")
	@ResponseStatus(HttpStatus.CREATED)
	public CommentResponse create(@AuthenticationPrincipal Jwt jwt, @PathVariable long postId,
			@Valid @RequestBody CommentRequest request) {
		return commentService.create(userId(jwt), postId, request);
	}

	/** コメント削除（F-13）。 */
	@DeleteMapping("/comments/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void delete(@AuthenticationPrincipal Jwt jwt, @PathVariable long id) {
		commentService.delete(userId(jwt), id);
	}

	private static long userId(Jwt jwt) {
		return Long.parseLong(jwt.getSubject());
	}

}
