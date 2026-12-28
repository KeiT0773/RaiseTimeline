package com.raisetimeline.backend.like;

import static com.raisetimeline.backend.CsrfSupport.withToken;
import static org.assertj.core.api.Assertions.assertThat;

import jakarta.servlet.http.Cookie;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import org.springframework.transaction.annotation.Transactional;

import com.raisetimeline.backend.CsrfSupport;
import com.raisetimeline.backend.TestUser;

/**
 * いいねの API（API 設計書 5.）のテスト。受け入れ基準は like.md 9.。
 * 実行前に docker compose up -d で PostgreSQL を起動しておく。
 * クラスに @Transactional を付け、登録した行はテストの終了時にロールバックする。
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class LikeControllerTest {

	private static final long MISSING_POST = 999999999L;

	@Autowired
	private MockMvcTester mvc;

	@Autowired
	private JdbcTemplate jdbc;

	private Cookie xsrf;
	private TestUser hanako;
	private TestUser taro;
	private long postId;

	@BeforeEach
	void setUp() {
		xsrf = CsrfSupport.fetchToken(mvc);
		hanako = TestUser.signup(mvc, xsrf, "hanako", "山田花子");
		taro = TestUser.signup(mvc, xsrf, "taro", "山田太郎");
		Long id = jdbc.queryForObject("INSERT INTO posts (user_id, content) VALUES (?, '太郎の投稿') RETURNING id",
				Long.class, taro.id());
		assertThat(id).isNotNull();
		postId = id;
	}

	@Test
	void いいねすると件数が増え投稿にもいいね済みと出る() {
		assertLiked(like(hanako, postId), 1, true);

		assertThat(mvc.get().uri("/api/posts/" + postId).cookie(hanako.access())).hasStatusOk()
				.bodyJson().satisfies(json -> {
					assertThat(json).extractingPath("$.likesCount").isEqualTo(1);
					assertThat(json).extractingPath("$.likedByMe").isEqualTo(true);
				});
	}

	@Test
	void 二回続けていいねしてもエラーにならず一件だけ増える() {
		assertLiked(like(hanako, postId), 1, true);
		assertLiked(like(hanako, postId), 1, true);
		assertThat(likeRows()).isEqualTo(1);
	}

	@Test
	void 取り消すと件数が減り二回続けて取り消しても変わらない() {
		like(hanako, postId);
		like(taro, postId);

		assertLiked(unlike(hanako, postId), 1, false);
		assertLiked(unlike(hanako, postId), 1, false);
		assertThat(likeRows()).isEqualTo(1);
	}

	@Test
	void 自分の投稿にもいいねできる() {
		assertLiked(like(taro, postId), 1, true);
	}

	@Test
	void 他のユーザーのいいねは自分のいいね済みにならない() {
		like(hanako, postId);

		assertThat(mvc.get().uri("/api/posts/" + postId).cookie(taro.access())).hasStatusOk()
				.bodyJson().satisfies(json -> {
					assertThat(json).extractingPath("$.likesCount").isEqualTo(1);
					assertThat(json).extractingPath("$.likedByMe").isEqualTo(false);
				});
	}

	@Test
	void 存在しない投稿へのいいねと取り消しは404になる() {
		for (MvcTestResult result : new MvcTestResult[] {like(hanako, MISSING_POST), unlike(hanako, MISSING_POST)}) {
			assertThat(result).hasStatus(HttpStatus.NOT_FOUND)
					.bodyJson().extractingPath("$.detail").isEqualTo("この投稿は存在しないか、削除されました");
		}
	}

	@Test
	void 未ログインではいいねできない() {
		assertThat(mvc.post().uri(uri(postId)).with(withToken(xsrf))).hasStatus(HttpStatus.UNAUTHORIZED);
		assertThat(mvc.delete().uri(uri(postId)).with(withToken(xsrf))).hasStatus(HttpStatus.UNAUTHORIZED);
	}

	@Test
	void CSRFのトークンが無いいいねは403になる() {
		assertThat(mvc.post().uri(uri(postId)).cookie(hanako.access())).hasStatus(HttpStatus.FORBIDDEN);
		assertThat(likeRows()).isZero();
	}

	private MvcTestResult like(TestUser user, long id) {
		return mvc.post().uri(uri(id)).cookie(user.access()).with(withToken(xsrf)).exchange();
	}

	private MvcTestResult unlike(TestUser user, long id) {
		return mvc.delete().uri(uri(id)).cookie(user.access()).with(withToken(xsrf)).exchange();
	}

	private static String uri(long id) {
		return "/api/posts/" + id + "/like";
	}

	private static void assertLiked(MvcTestResult result, int likesCount, boolean likedByMe) {
		assertThat(result).hasStatusOk().bodyJson().satisfies(json -> {
			assertThat(json).extractingPath("$.likesCount").isEqualTo(likesCount);
			assertThat(json).extractingPath("$.likedByMe").isEqualTo(likedByMe);
		});
	}

	private int likeRows() {
		Integer count = jdbc.queryForObject("SELECT COUNT(*) FROM likes WHERE post_id = ?", Integer.class, postId);
		return count == null ? 0 : count;
	}

}
