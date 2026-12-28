package com.raisetimeline.backend.like;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

/**
 * likes の読み書き。SQL は resources/mapper/like/LikeMapper.xml。
 */
@Mapper
public interface LikeMapper {

	/** いいねを登録する。既にあれば何もしない。 */
	void insertIfAbsent(@Param("userId") long userId, @Param("postId") long postId);

	/** いいねを削除する。無ければ何もしない。 */
	void delete(@Param("userId") long userId, @Param("postId") long postId);

	/** 投稿のいいね数。 */
	long countByPostId(@Param("postId") long postId);

}
