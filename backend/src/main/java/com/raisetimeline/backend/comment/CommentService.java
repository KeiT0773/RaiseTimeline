package com.raisetimeline.backend.comment;

import java.util.List;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.raisetimeline.backend.common.ForbiddenException;
import com.raisetimeline.backend.common.NotFoundException;
import com.raisetimeline.backend.post.PostService;

/**
 * コメントの一覧・作成・削除（comment.md F-11〜F-13）。
 * コメントした本人かどうかはここで確かめる（画面でボタンを隠すだけにしない。要件定義書 9.）。
 */
@Service
@Transactional(readOnly = true)
public class CommentService {

	static final String ALREADY_DELETED = "このコメントは既に削除されています";
	static final String NOT_OWNER = "このコメントを削除する権限がありません";

	private final CommentMapper commentMapper;
	private final PostService postService;

	public CommentService(CommentMapper commentMapper, PostService postService) {
		this.commentMapper = commentMapper;
		this.postService = postService;
	}

	/**
	 * コメント一覧（F-12）。古い順に全件。
	 *
	 * @throws NotFoundException 投稿が存在しない（削除済みを含む）とき
	 */
	public List<CommentResponse> list(long currentUserId, long postId) {
		postService.requireExisting(postId);
		return commentMapper.findByPostId(postId).stream()
				.map(row -> CommentResponse.from(row, currentUserId))
				.toList();
	}

	/**
	 * コメント作成（F-11）。コメントした人は常にログイン中の利用者自身。
	 *
	 * @throws NotFoundException 投稿が存在しない（削除済みを含む）とき
	 */
	@Transactional
	public CommentResponse create(long currentUserId, long postId, CommentRequest request) {
		postService.lockExisting(postId);
		long id = commentMapper.insert(currentUserId, postId, request.content());
		return CommentResponse.from(commentMapper.findById(id), currentUserId);
	}

	/**
	 * コメント削除（F-13）。本人のコメントに限って削除し、0 行だったときに理由を見分ける（PostService と同じ方式）。
	 *
	 * @throws ForbiddenException 他人のコメントのとき（自分の投稿に付いたものでも消せない）
	 * @throws NotFoundException  コメントが存在しない（削除済みを含む）とき
	 */
	@Transactional
	public void delete(long currentUserId, long id) {
		if (commentMapper.delete(id, currentUserId) > 0) {
			return;
		}
		CommentRow row = commentMapper.findById(id);
		if (row == null || row.userId() == currentUserId) {
			throw new NotFoundException(ALREADY_DELETED);
		}
		throw new ForbiddenException(NOT_OWNER);
	}

}
