package com.raisetimeline.backend.follow;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.raisetimeline.backend.common.BadRequestException;
import com.raisetimeline.backend.common.NotFoundException;
import com.raisetimeline.backend.user.UserService;

/**
 * フォローする・解除する（follow.md F-19）。
 * 同じ操作を 2 回受けても結果が変わらないように、「切り替え」ではなく 2 つの操作に分ける。
 */
@Service
@Transactional(readOnly = true)
public class FollowService {

	static final String SELF = "自分自身はフォローできません";

	private final FollowMapper followMapper;
	private final UserService userService;

	public FollowService(FollowMapper followMapper, UserService userService) {
		this.followMapper = followMapper;
		this.userService = userService;
	}

	/**
	 * フォローする。既にフォロー済みなら何も変えない。
	 *
	 * @throws BadRequestException 相手が自分自身のとき
	 * @throws NotFoundException   相手が存在しないとき
	 */
	@Transactional
	public FollowResponse follow(long currentUserId, String username) {
		long targetId = findTargetId(currentUserId, username);
		followMapper.insertIfAbsent(currentUserId, targetId);
		return new FollowResponse(followMapper.countFollowers(targetId), true);
	}

	/**
	 * フォローを解除する。フォローしていなければ何も変えない。
	 *
	 * @throws BadRequestException 相手が自分自身のとき
	 * @throws NotFoundException   相手が存在しないとき
	 */
	@Transactional
	public FollowResponse unfollow(long currentUserId, String username) {
		long targetId = findTargetId(currentUserId, username);
		followMapper.delete(currentUserId, targetId);
		return new FollowResponse(followMapper.countFollowers(targetId), false);
	}

	private long findTargetId(long currentUserId, String username) {
		long targetId = userService.findId(username);
		if (targetId == currentUserId) {
			throw new BadRequestException(SELF);
		}
		return targetId;
	}

}
