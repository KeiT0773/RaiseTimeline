package com.raisetimeline.backend.comment;

import java.util.List;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

/**
 * comments の読み書き。SQL は resources/mapper/comment/CommentMapper.xml。
 */
@Mapper
public interface CommentMapper {

	/** 投稿のコメントを古い順に全件取る。 */
	List<CommentRow> findByPostId(@Param("postId") long postId);

	/** 1 件取る。無ければ null。 */
	CommentRow findById(@Param("id") long id);

	/** 登録し、採番された id を返す。 */
	long insert(@Param("userId") long userId, @Param("postId") long postId, @Param("content") String content);

	/**
	 * コメントした本人のコメントだけ削除する。
	 *
	 * @return 削除した行数（他人のコメント・存在しないコメントなら 0）
	 */
	int delete(@Param("id") long id, @Param("userId") long userId);

}
