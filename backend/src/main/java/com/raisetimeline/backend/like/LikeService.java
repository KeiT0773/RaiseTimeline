package com.raisetimeline.backend.like;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.raisetimeline.backend.common.NotFoundException;
import com.raisetimeline.backend.post.PostService;

/**
 * いいねを付ける・外す（like.md F-14）。
 * 同じ操作を 2 回受けても結果が変わらないように、「切り替え」ではなく 2 つの操作に分ける。
 */
@Service
@Transactional(readOnly = true)
public class LikeService {

	private final LikeMapper likeMapper;
	private final PostService postService;

	public LikeService(LikeMapper likeMapper, PostService postService) {
		this.likeMapper = likeMapper;
		this.postService = postService;
	}

	/**
	 * いいねを付ける。既にいいね済みなら何も変えない。
	 *
	 * @throws NotFoundException 投稿が存在しない（削除済みを含む）とき
	 */
	@Transactional
	public LikeResponse like(long currentUserId, long postId) {
		postService.lockExisting(postId);
		likeMapper.insertIfAbsent(currentUserId, postId);
		return new LikeResponse(likeMapper.countByPostId(postId), true);
	}

	/**
	 * いいねを外す。いいねしていなければ何も変えない。
	 *
	 * @throws NotFoundException 投稿が存在しない（削除済みを含む）とき
	 */
	@Transactional
	public LikeResponse unlike(long currentUserId, long postId) {
		postService.lockExisting(postId);
		likeMapper.delete(currentUserId, postId);
		return new LikeResponse(likeMapper.countByPostId(postId), false);
	}

}
