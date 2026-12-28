package com.raisetimeline.backend.follow;

import static com.raisetimeline.backend.CsrfSupport.withToken;
import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;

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
 * フォローの API（API 設計書 8.）のテスト。受け入れ基準は follow.md 9.。
 * 実行前に docker compose up -d で PostgreSQL を起動しておく。
 * クラスに @Transactional を付け、登録した行はテストの終了時にロールバックする。
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class FollowControllerTest {

	@Autowired
	private MockMvcTester mvc;

	@Autowired
	private JdbcTemplate jdbc;

	private Cookie xsrf;
	private TestUser hanako;
	private TestUser taro;

	@BeforeEach
	void setUp() {
		xsrf = CsrfSupport.fetchToken(mvc);
		hanako = TestUser.signup(mvc, xsrf, "hanako", "山田花子");
		taro = TestUser.signup(mvc, xsrf, "taro", "山田太郎");
	}

	@Test
	void フォローすると相手のフォロワーと自分のフォロー数が増える() {
		// ユーザー名の大文字と小文字は区別しない
		assertFollowed(follow(hanako, "TARO"), 1, true);

		assertThat(get(hanako, "/api/users/taro")).bodyJson().satisfies(json -> {
			assertThat(json).extractingPath("$.followersCount").isEqualTo(1);
			assertThat(json).extractingPath("$.followingCount").isEqualTo(0);
			assertThat(json).extractingPath("$.followedByMe").isEqualTo(true);
		});
		assertThat(get(hanako, "/api/users/hanako")).bodyJson().extractingPath("$.followingCount").isEqualTo(1);
	}

	@Test
	void 二回続けてフォローしてもエラーにならず一行だけになる() {
		assertFollowed(follow(hanako, "taro"), 1, true);
		assertFollowed(follow(hanako, "taro"), 1, true);
		assertThat(followRows()).isEqualTo(1);
	}

	@Test
	void 解除すると自分のフォローだけが消え二回続けて解除しても変わらない() {
		TestUser jiro = TestUser.signup(mvc, xsrf, "jiro", "山田次郎");
		follow(hanako, "taro");
		follow(jiro, "taro");
		follow(taro, "hanako");

		assertFollowed(unfollow(hanako, "taro"), 1, false);
		assertFollowed(unfollow(hanako, "taro"), 1, false);
		assertThat(followRows()).isEqualTo(2);
	}

	@Test
	void フォローした人の投稿がフォロー中のタブに出て解除すると消える() {
		jdbc.update("INSERT INTO posts (user_id, content) VALUES (?, '太郎の投稿')", taro.id());

		follow(hanako, "taro");
		assertThat(get(hanako, "/api/posts?tab=following"))
				.bodyJson().extractingPath("$.posts[*].content").asArray().containsExactly("太郎の投稿");
		unfollow(hanako, "taro");
		assertThat(get(hanako, "/api/posts?tab=following")).bodyJson().extractingPath("$.posts").asArray().isEmpty();
	}

	@Test
	void 自分自身へのフォローと解除は400で行が増えない() {
		for (MvcTestResult result : List.of(follow(hanako, "hanako"), follow(hanako, "Hanako"), unfollow(hanako, "hanako"))) {
			assertThat(result).hasStatus(HttpStatus.BAD_REQUEST)
					.bodyJson().extractingPath("$.detail").isEqualTo("自分自身はフォローできません");
		}
		assertThat(followRows()).isZero();
	}

	@Test
	void 存在しないユーザーへのフォローと解除は404になる() {
		for (MvcTestResult result : List.of(follow(hanako, "nobody"), unfollow(hanako, "nobody"))) {
			assertThat(result).hasStatus(HttpStatus.NOT_FOUND)
					.bodyJson().extractingPath("$.detail").isEqualTo("このユーザーは存在しません");
		}
	}

	@Test
	void 未ログインは401でCSRFのトークンが無ければ403になる() {
		assertThat(mvc.post().uri(uri("taro")).with(withToken(xsrf))).hasStatus(HttpStatus.UNAUTHORIZED);
		assertThat(mvc.delete().uri(uri("taro")).with(withToken(xsrf))).hasStatus(HttpStatus.UNAUTHORIZED);
		assertThat(mvc.post().uri(uri("taro")).cookie(hanako.access())).hasStatus(HttpStatus.FORBIDDEN);
		assertThat(mvc.delete().uri(uri("taro")).cookie(hanako.access())).hasStatus(HttpStatus.FORBIDDEN);
		assertThat(followRows()).isZero();
	}

	private static String uri(String username) {
		return "/api/users/" + username + "/follow";
	}

	private MvcTestResult follow(TestUser user, String username) {
		return mvc.post().uri(uri(username)).cookie(user.access()).with(withToken(xsrf)).exchange();
	}

	private MvcTestResult unfollow(TestUser user, String username) {
		return mvc.delete().uri(uri(username)).cookie(user.access()).with(withToken(xsrf)).exchange();
	}

	private MvcTestResult get(TestUser user, String uri) {
		return mvc.get().uri(uri).cookie(user.access()).exchange();
	}

	private static void assertFollowed(MvcTestResult result, int followersCount, boolean followedByMe) {
		assertThat(result).hasStatusOk().bodyJson().satisfies(json -> {
			assertThat(json).extractingPath("$.followersCount").isEqualTo(followersCount);
			assertThat(json).extractingPath("$.followedByMe").isEqualTo(followedByMe);
		});
	}

	private int followRows() {
		Integer count = jdbc.queryForObject("SELECT COUNT(*) FROM follows", Integer.class);
		return count == null ? 0 : count;
	}

}
