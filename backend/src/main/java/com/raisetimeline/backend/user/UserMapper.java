package com.raisetimeline.backend.user;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

/**
 * users の読み書き。SQL は resources/mapper/user/UserMapper.xml。
 */
@Mapper
public interface UserMapper {

	/** 登録する。採番された id は user.id に書き戻される。 */
	void insert(User user);

	/** ユーザー名が使われているか（大文字と小文字を区別しない。lower(username) の一意索引と同じ判定）。 */
	boolean existsByUsernameIgnoreCase(@Param("username") String username);

	/** メールアドレスが使われているか（保存時に小文字にそろえているため、そのまま比べる）。 */
	boolean existsByEmail(@Param("email") String email);

	User findByEmail(@Param("email") String email);

	User findById(@Param("id") long id);

	/** 表示名と自己紹介を書き換える（自己紹介は null なら未設定）。 */
	void updateProfile(@Param("id") long id, @Param("displayName") String displayName, @Param("bio") String bio);

	/** ユーザー名から ID を求める（大文字と小文字を区別しない）。無ければ null。 */
	Long findIdByUsername(@Param("username") String username);

	/**
	 * プロフィールと件数・フォローの状態を取る（ER図・テーブル定義 3.4）。ユーザー名の大文字と小文字は区別しない。無ければ null。
	 *
	 * @param currentUserId ログイン中の利用者。フォローの状態を調べるのに使う
	 */
	ProfileRow findProfile(@Param("username") String username, @Param("currentUserId") long currentUserId);

}
