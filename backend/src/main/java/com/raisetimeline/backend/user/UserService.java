package com.raisetimeline.backend.user;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.raisetimeline.backend.common.NotFoundException;
import com.raisetimeline.backend.post.PostService;
import com.raisetimeline.backend.post.TimelineCursor;
import com.raisetimeline.backend.post.TimelineResponse;

/**
 * プロフィールの表示・編集（profile.md F-16・F-18、follow.md F-20）。ユーザー名の大文字と小文字は区別しない。
 */
@Service
@Transactional(readOnly = true)
public class UserService {

	static final String NOT_FOUND = "このユーザーは存在しません";

	private final UserMapper userMapper;
	private final PostService postService;

	public UserService(UserMapper userMapper, PostService postService) {
		this.userMapper = userMapper;
		this.postService = postService;
	}

	/**
	 * プロフィールと件数・フォローの状態。
	 *
	 * @throws NotFoundException ユーザーが存在しないとき
	 */
	public ProfileResponse profile(long currentUserId, String username) {
		ProfileRow row = userMapper.findProfile(username, currentUserId);
		if (row == null) {
			throw new NotFoundException(NOT_FOUND);
		}
		return ProfileResponse.from(row, currentUserId);
	}

	/**
	 * このユーザーの投稿の 1 ページ分。
	 *
	 * @throws NotFoundException ユーザーが存在しないとき
	 */
	public TimelineResponse posts(long currentUserId, String username, TimelineCursor before) {
		return postService.postsByAuthor(currentUserId, findId(username), before);
	}

	/**
	 * 自分の表示名・自己紹介を更新し、更新後のプロフィールを返す（F-18）。
	 *
	 * @throws NotFoundException トークンは有効でも、ユーザーが削除されているとき
	 */
	@Transactional
	public ProfileResponse updateProfile(long currentUserId, ProfileRequest request) {
		User user = userMapper.findById(currentUserId);
		if (user == null) {
			throw new NotFoundException(NOT_FOUND);
		}
		userMapper.updateProfile(currentUserId, request.displayName(), request.bio());
		return profile(currentUserId, user.getUsername());
	}

	/**
	 * ユーザー名から ID を求める。
	 *
	 * @throws NotFoundException ユーザーが存在しないとき
	 */
	public long findId(String username) {
		Long id = userMapper.findIdByUsername(username);
		if (id == null) {
			throw new NotFoundException(NOT_FOUND);
		}
		return id;
	}

}
