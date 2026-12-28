package com.raisetimeline.backend.follow;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

/**
 * follows の読み書き。SQL は resources/mapper/follow/FollowMapper.xml。
 */
@Mapper
public interface FollowMapper {

	/** フォローを登録する。既にあれば何もしない。 */
	void insertIfAbsent(@Param("followerId") long followerId, @Param("followedId") long followedId);

	/** フォローを削除する。無ければ何もしない。 */
	void delete(@Param("followerId") long followerId, @Param("followedId") long followedId);

	/** このユーザーをフォローしている人数。 */
	long countFollowers(@Param("userId") long userId);

}
