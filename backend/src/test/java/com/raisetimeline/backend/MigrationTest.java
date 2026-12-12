package com.raisetimeline.backend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

/**
 * Flyway のマイグレーションが起動時に適用され、テーブル定義が ER図・テーブル定義 2. と一致することを確かめる。
 * 実行前に docker compose up -d で PostgreSQL を起動しておく。
 * クラスに @Transactional を付け、各テストで入れた行はテストの終了時にロールバックする。
 */
@SpringBootTest
@Transactional
class MigrationTest {

	private static final String INSERT_USER =
			"INSERT INTO users (username, display_name, email, password_digest) VALUES (?, ?, ?, ?)";

	@Autowired
	private JdbcTemplate jdbc;

	@Test
	void 起動時にV1が適用されている() {
		Boolean success = jdbc.queryForObject(
				"SELECT success FROM flyway_schema_history WHERE version = '1'", Boolean.class);
		assertThat(success).isTrue();
	}

	@Test
	void ユーザー名は大文字と小文字を区別せずに一意() {
		jdbc.update(INSERT_USER, "Hanako", "花子", "hanako@example.com", "x");

		assertThatThrownBy(() -> jdbc.update(INSERT_USER, "hanako", "花子2", "hanako2@example.com", "x"))
				.isInstanceOf(DuplicateKeyException.class)
				.hasMessageContaining("uq_users_username_lower");
	}

	@Test
	void メールアドレスは一意() {
		jdbc.update(INSERT_USER, "taro", "太郎", "taro@example.com", "x");

		assertThatThrownBy(() -> jdbc.update(INSERT_USER, "taro2", "太郎2", "taro@example.com", "x"))
				.isInstanceOf(DuplicateKeyException.class)
				.hasMessageContaining("uq_users_email");
	}

	// PostgreSQL は 1 つのトランザクションで SQL が失敗すると以降の SQL を受け付けないため、
	// 失敗させる SQL はテスト 1 つにつき 1 回にする。

	@Test
	void ユーザー名が2文字だと保存できない() {
		assertThatThrownBy(() -> jdbc.update(INSERT_USER, "ab", "短い", "ab@example.com", "x"))
				.isInstanceOf(DataIntegrityViolationException.class)
				.hasMessageContaining("ck_users_username_format");
	}

	@Test
	void ユーザー名に英数字とアンダースコア以外を含むと保存できない() {
		assertThatThrownBy(() -> jdbc.update(INSERT_USER, "a-b-c", "記号", "abc@example.com", "x"))
				.isInstanceOf(DataIntegrityViolationException.class)
				.hasMessageContaining("ck_users_username_format");
	}

	@Test
	void 起動時にV4までが適用されている() {
		Integer applied = jdbc.queryForObject(
				"SELECT COUNT(*) FROM flyway_schema_history WHERE version IN ('3', '4') AND success", Integer.class);
		assertThat(applied).isEqualTo(2);
	}

	@Test
	void 投稿の作成日時と更新日時は同じ値で入る() {
		long userId = insertUser("hanako");
		jdbc.update("INSERT INTO posts (user_id, content) VALUES (?, 'こんにちは')", userId);

		// 更新日時が作成日時と違えば「編集済み」と判定するため、作成時は同じ値でなければならない
		Boolean same = jdbc.queryForObject("SELECT created_at = updated_at FROM posts WHERE user_id = ?", Boolean.class, userId);
		assertThat(same).isTrue();
	}

	@Test
	void 投稿の本文は281文字だと保存できない() {
		long userId = insertUser("hanako");

		assertThatThrownBy(() -> jdbc.update("INSERT INTO posts (user_id, content) VALUES (?, ?)", userId, "あ".repeat(281)))
				.isInstanceOf(DataIntegrityViolationException.class);
	}

	@Test
	void 同じ投稿に2回いいねできない() {
		long userId = insertUser("hanako");
		Long postId = jdbc.queryForObject("INSERT INTO posts (user_id, content) VALUES (?, 'x') RETURNING id", Long.class, userId);
		jdbc.update("INSERT INTO likes (user_id, post_id) VALUES (?, ?)", userId, postId);

		assertThatThrownBy(() -> jdbc.update("INSERT INTO likes (user_id, post_id) VALUES (?, ?)", userId, postId))
				.isInstanceOf(DuplicateKeyException.class)
				.hasMessageContaining("uq_likes_user_id_post_id");
	}

	@Test
	void 自分自身はフォローできない() {
		long userId = insertUser("hanako");

		assertThatThrownBy(() -> jdbc.update("INSERT INTO follows (follower_id, followed_id) VALUES (?, ?)", userId, userId))
				.isInstanceOf(DataIntegrityViolationException.class)
				.hasMessageContaining("ck_follows_not_self");
	}

	@Test
	void 同じ人を2回フォローできない() {
		long hanako = insertUser("hanako");
		long taro = insertUser("taro");
		jdbc.update("INSERT INTO follows (follower_id, followed_id) VALUES (?, ?)", hanako, taro);

		assertThatThrownBy(() -> jdbc.update("INSERT INTO follows (follower_id, followed_id) VALUES (?, ?)", hanako, taro))
				.isInstanceOf(DuplicateKeyException.class)
				.hasMessageContaining("uq_follows_follower_id_followed_id");
	}

	@Test
	void ユーザーを削除すると投稿といいねも消える() {
		long hanako = insertUser("hanako");
		long taro = insertUser("taro");
		Long postId = jdbc.queryForObject("INSERT INTO posts (user_id, content) VALUES (?, 'x') RETURNING id", Long.class, hanako);
		jdbc.update("INSERT INTO likes (user_id, post_id) VALUES (?, ?)", taro, postId);

		jdbc.update("DELETE FROM users WHERE id = ?", hanako);

		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM posts WHERE id = ?", Integer.class, postId)).isZero();
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM likes WHERE post_id = ?", Integer.class, postId)).isZero();
	}

	private long insertUser(String username) {
		jdbc.update(INSERT_USER, username, username, username + "@example.com", "x");
		Long id = jdbc.queryForObject("SELECT id FROM users WHERE username = ?", Long.class, username);
		assertThat(id).isNotNull();
		return id;
	}

	@Test
	void 作成日時と更新日時は省略すると現在時刻が入る() {
		jdbc.update(INSERT_USER, "jiro", "次郎", "jiro@example.com", "x");

		Boolean filled = jdbc.queryForObject(
				"SELECT created_at IS NOT NULL AND updated_at IS NOT NULL FROM users WHERE username = 'jiro'",
				Boolean.class);
		assertThat(filled).isTrue();
	}

}
