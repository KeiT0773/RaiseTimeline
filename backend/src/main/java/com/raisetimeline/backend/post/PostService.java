package com.raisetimeline.backend.post;

import java.util.List;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.raisetimeline.backend.common.ForbiddenException;
import com.raisetimeline.backend.common.NotFoundException;

/**
 * タイムライン・投稿の作成・詳細・編集・削除（timeline.md F-05〜F-07, F-21, F-25、post.md F-08〜F-10, F-24）。
 * 投稿者本人かどうかはここで確かめる（画面でボタンを隠すだけにしない。要件定義書 9.）。
 */
@Service
@Transactional(readOnly = true)
public class PostService {

	/** 1 ページの件数（timeline.md F-06）。 */
	static final int PAGE_SIZE = 20;

	/** 新着の件数を数える上限。画面は 20 件を超えたら「20 件以上」と表示する（timeline.md F-25）。 */
	static final int NEW_COUNT_LIMIT = PAGE_SIZE + 1;

	static final String NOT_FOUND = "この投稿は存在しないか、削除されました";
	static final String ALREADY_DELETED = "この投稿は既に削除されています";
	static final String NOT_OWNER = "この投稿を変更する権限がありません";

	private final PostMapper postMapper;

	public PostService(PostMapper postMapper) {
		this.postMapper = postMapper;
	}

	/** タイムラインの 1 ページ分（F-05, F-06, F-21）。 */
	public TimelineResponse timeline(long currentUserId, boolean followingOnly, TimelineCursor before) {
		return toPage(postMapper.findTimeline(currentUserId, followingOnly, before, PAGE_SIZE + 1), currentUserId);
	}

	/** 1 人のユーザーの投稿の 1 ページ分（プロフィール。profile.md F-16）。 */
	public TimelineResponse postsByAuthor(long currentUserId, long authorId, TimelineCursor before) {
		return toPage(postMapper.findByAuthor(currentUserId, authorId, before, PAGE_SIZE + 1), currentUserId);
	}

	/** 1 ページ分の応答にする。続きがあるかを知るため 1 件多く取った行を受け取り、多かった分は返さない。 */
	private static TimelineResponse toPage(List<PostRow> rows, long currentUserId) {
		boolean hasNext = rows.size() > PAGE_SIZE;
		List<PostRow> page = hasNext ? rows.subList(0, PAGE_SIZE) : rows;

		String nextCursor = hasNext ? page.getLast().cursor().format() : null;
		String headCursor = page.isEmpty() ? null : page.getFirst().cursor().format();
		List<PostResponse> posts = page.stream().map(row -> PostResponse.from(row, currentUserId)).toList();
		return new TimelineResponse(posts, nextCursor, headCursor);
	}

	/** after より新しい、自分以外の投稿の件数（F-25）。 */
	public NewPostCountResponse countNewer(long currentUserId, boolean followingOnly, TimelineCursor after) {
		return new NewPostCountResponse(postMapper.countNewer(currentUserId, followingOnly, after, NEW_COUNT_LIMIT));
	}

	/** 投稿詳細（F-09）。 */
	public PostResponse find(long currentUserId, long id) {
		PostRow row = postMapper.findById(id, currentUserId);
		if (row == null) {
			throw new NotFoundException(NOT_FOUND);
		}
		return PostResponse.from(row, currentUserId);
	}

	/**
	 * 投稿があることを確かめる（読み取りだけのとき。書き込むときは lockExisting を使う）。
	 *
	 * @throws NotFoundException 投稿が存在しない（削除済みを含む）とき
	 */
	public void requireExisting(long id) {
		if (postMapper.findUserIdById(id) == null) {
			throw new NotFoundException(NOT_FOUND);
		}
	}

	/**
	 * いいね・コメントの対象の投稿があることを確かめ、トランザクションが終わるまで削除されないようにする。
	 * 確認の直後に投稿が削除され、外部キーの違反（500）になるのを防ぐ。
	 *
	 * @throws NotFoundException 投稿が存在しない（削除済みを含む）とき
	 */
	@Transactional
	public void lockExisting(long id) {
		if (postMapper.lockById(id) == null) {
			throw new NotFoundException(NOT_FOUND);
		}
	}

	/** 投稿作成（F-08）。投稿者は常にログイン中の利用者自身。 */
	@Transactional
	public PostResponse create(long currentUserId, PostRequest request) {
		long id = postMapper.insert(currentUserId, request.content());
		return find(currentUserId, id);
	}

	/**
	 * 本文の編集（F-24）。
	 *
	 * @throws ForbiddenException 他人の投稿のとき
	 * @throws NotFoundException  投稿が存在しない（削除済みを含む）とき
	 */
	@Transactional
	public PostResponse update(long currentUserId, long id, PostRequest request) {
		if (postMapper.updateContent(id, currentUserId, request.content()) == 0) {
			throw notOwnedOrMissing(currentUserId, id);
		}
		return find(currentUserId, id);
	}

	/**
	 * 投稿削除（F-10）。いいね・コメントは DB の ON DELETE CASCADE で一緒に消える。
	 *
	 * @throws ForbiddenException 他人の投稿のとき
	 * @throws NotFoundException  投稿が存在しない（削除済みを含む）とき
	 */
	@Transactional
	public void delete(long currentUserId, long id) {
		if (postMapper.delete(id, currentUserId) == 0) {
			throw notOwnedOrMissing(currentUserId, id);
		}
	}

	/**
	 * 本人の投稿に限って更新・削除し、0 行だったときに理由を見分ける。
	 * 先に持ち主を確かめてから更新する方式と違い、確認と更新の間に他の要求が割り込んでも他人の投稿は変わらない。
	 */
	private RuntimeException notOwnedOrMissing(long currentUserId, long id) {
		Long ownerId = postMapper.findUserIdById(id);
		if (ownerId == null) {
			return new NotFoundException(ALREADY_DELETED);
		}
		// 本人の投稿で 0 行になるのは、確認の直前に削除と同時に行われた場合だけ。その場合も削除済みとして扱う
		return ownerId == currentUserId ? new NotFoundException(ALREADY_DELETED) : new ForbiddenException(NOT_OWNER);
	}

}
