package com.raisetimeline.backend.post;

import java.util.List;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

/**
 * posts の読み書き。SQL は resources/mapper/post/PostMapper.xml。
 */
@Mapper
public interface PostMapper {

	/**
	 * タイムラインの 1 ページ分を新しい順に取る（ER図・テーブル定義 3.2・3.3）。
	 *
	 * @param followingOnly 「フォロー中」なら true（フォローしているユーザーと自分の投稿だけ）
	 * @param before        この位置より古いものを取る。null なら先頭から
	 */
	List<PostRow> findTimeline(@Param("currentUserId") long currentUserId, @Param("followingOnly") boolean followingOnly,
			@Param("before") TimelineCursor before, @Param("limit") int limit);

	/**
	 * 1 人のユーザーの投稿を 1 ページ分、新しい順に取る（プロフィール。ER図・テーブル定義 3.3）。
	 *
	 * @param before この位置より古いものを取る。null なら先頭から
	 */
	List<PostRow> findByAuthor(@Param("currentUserId") long currentUserId, @Param("authorId") long authorId,
			@Param("before") TimelineCursor before, @Param("limit") int limit);

	/** 1 件取る。無ければ null。 */
	PostRow findById(@Param("id") long id, @Param("currentUserId") long currentUserId);

	/**
	 * after より新しい、自分以外の投稿の件数を limit 件まで数える（ER図・テーブル定義 3.3.1）。
	 *
	 * @param after この位置より新しいものを数える。null なら全件
	 */
	int countNewer(@Param("currentUserId") long currentUserId, @Param("followingOnly") boolean followingOnly,
			@Param("after") TimelineCursor after, @Param("limit") int limit);

	/** 登録し、採番された id を返す。 */
	long insert(@Param("userId") long userId, @Param("content") String content);

	/**
	 * 投稿者本人の投稿だけ本文を書き換える。本文が変わったときだけ updated_at を更新する（編集済みの判定。post.md F-24）。
	 *
	 * @return 書き換えた行数（他人の投稿・存在しない投稿なら 0）
	 */
	int updateContent(@Param("id") long id, @Param("userId") long userId, @Param("content") String content);

	/**
	 * 投稿者本人の投稿だけ削除する。いいね・コメントの行は外部キーの ON DELETE CASCADE で消える。
	 *
	 * @return 削除した行数（他人の投稿・存在しない投稿なら 0）
	 */
	int delete(@Param("id") long id, @Param("userId") long userId);

	/** トランザクションが終わるまで投稿が削除されないようにし、id を返す。無ければ null。 */
	Long lockById(@Param("id") long id);

	/** 投稿者の ID。投稿が無ければ null。更新・削除が 0 行だったときに、403 と 404 を見分けるために使う。 */
	Long findUserIdById(@Param("id") long id);

}
