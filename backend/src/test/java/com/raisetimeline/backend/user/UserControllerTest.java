package com.raisetimeline.backend.user;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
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

import com.jayway.jsonpath.JsonPath;
import com.raisetimeline.backend.CsrfSupport;
import com.raisetimeline.backend.TestUser;

/**
 * プロフィールの API（API 設計書 7.）のテスト。受け入れ基準は profile.md 9.・follow.md 9.。
 * 実行前に docker compose up -d で PostgreSQL を起動しておく。
 * クラスに @Transactional を付け、登録した行はテストの終了時にロールバックする。
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class UserControllerTest {

	private static final OffsetDateTime BASE = OffsetDateTime.of(2026, 12, 1, 0, 0, 0, 0, ZoneOffset.UTC);

	@Autowired
	private MockMvcTester mvc;

	@Autowired
	private JdbcTemplate jdbc;

	private TestUser hanako;
	private TestUser taro;
	private TestUser jiro;
	private TestUser saburo;

	@BeforeEach
	void setUp() {
		Cookie xsrf = CsrfSupport.fetchToken(mvc);
		hanako = TestUser.signup(mvc, xsrf, "hanako", "山田花子");
		taro = TestUser.signup(mvc, xsrf, "taro", "山田太郎");
		jiro = TestUser.signup(mvc, xsrf, "jiro", "山田次郎");
		saburo = TestUser.signup(mvc, xsrf, "saburo", "山田三郎");
	}

	@Test
	void プロフィールと件数とフォローの状態を返しメールアドレスは返さない() {
		jdbc.update("UPDATE users SET bio = '毎日 1 投稿が目標！' WHERE id = ?", hanako.id());
		insertPost(hanako, "1 件目", BASE);
		insertPost(taro, "他の人の投稿", BASE);
		// 花子は 3 人をフォローし、2 人にフォローされている
		for (TestUser user : List.of(taro, jiro, saburo)) {
			follow(hanako, user);
		}
		follow(taro, hanako);
		follow(jiro, hanako);

		MvcTestResult result = get(taro, "/api/users/hanako");
		assertThat(result).hasStatusOk().bodyJson().satisfies(json -> {
			assertThat(json).extractingPath("$.username").isEqualTo("hanako");
			assertThat(json).extractingPath("$.displayName").isEqualTo("山田花子");
			assertThat(json).extractingPath("$.bio").isEqualTo("毎日 1 投稿が目標！");
			assertThat(json).extractingPath("$.createdAt").asString().endsWith("Z");
			assertThat(json).extractingPath("$.postsCount").isEqualTo(1);
			assertThat(json).extractingPath("$.followingCount").isEqualTo(3);
			assertThat(json).extractingPath("$.followersCount").isEqualTo(2);
			assertThat(json).extractingPath("$.followedByMe").isEqualTo(true);
			assertThat(json).extractingPath("$.followsMe").isEqualTo(true);
			assertThat(json).extractingPath("$.me").isEqualTo(false);
		});
		assertThat(body(result)).doesNotContain("example.com").doesNotContain("password");
	}

	@Test
	void フォローの向きを取り違えない() {
		follow(saburo, hanako);

		assertFollowState(get(saburo, "/api/users/hanako"), true, false);
		assertFollowState(get(hanako, "/api/users/saburo"), false, true);
	}

	@Test
	void 自分のプロフィールはmeになり未設定の自己紹介はnullになる() {
		assertThat(get(hanako, "/api/users/hanako")).hasStatusOk().bodyJson().satisfies(json -> {
			assertThat(json).extractingPath("$.me").isEqualTo(true);
			assertThat(json).extractingPath("$.bio").isNull();
		});
	}

	@Test
	void ユーザー名の大文字と小文字を区別しない() {
		insertPost(hanako, "花子の投稿", BASE);

		assertThat(get(taro, "/api/users/HANAKO")).hasStatusOk()
				.bodyJson().extractingPath("$.username").isEqualTo("hanako");
		assertThat(contents(get(taro, "/api/users/HANAKO/posts"))).containsExactly("花子の投稿");
	}

	@Test
	void 存在しないユーザーは404になる() {
		for (String uri : List.of("/api/users/nobody", "/api/users/nobody/posts")) {
			assertThat(get(hanako, uri)).hasStatus(HttpStatus.NOT_FOUND)
					.bodyJson().extractingPath("$.detail").isEqualTo("このユーザーは存在しません");
		}
	}

	@Test
	void 投稿25件をそのユーザーの分だけ新しい順に20件と5件で読み込める() {
		for (int i = 1; i <= 25; i++) {
			insertPost(hanako, "投稿 " + i, BASE.plusMinutes(i));
			insertPost(taro, "太郎 " + i, BASE.plusMinutes(i));
		}

		MvcTestResult page1 = get(taro, "/api/users/hanako/posts");
		assertThat(contents(page1)).hasSize(20).first().isEqualTo("投稿 25");
		String cursor = JsonPath.read(body(page1), "$.nextCursor");
		MvcTestResult page2 = get(taro, "/api/users/hanako/posts?before=" + cursor);
		assertThat(contents(page2)).containsExactly("投稿 5", "投稿 4", "投稿 3", "投稿 2", "投稿 1");
		assertThat(JsonPath.<String>read(body(page2), "$.nextCursor")).isNull();
	}

	@Test
	void 形式の正しくないカーソルは400になる() {
		assertThat(get(taro, "/api/users/hanako/posts?before=abc")).hasStatus(HttpStatus.BAD_REQUEST);
	}

	@Test
	void 未ログインではプロフィールを見られない() {
		assertThat(mvc.get().uri("/api/users/hanako")).hasStatus(HttpStatus.UNAUTHORIZED);
		assertThat(mvc.get().uri("/api/users/hanako/posts")).hasStatus(HttpStatus.UNAUTHORIZED);
	}

	private MvcTestResult get(TestUser user, String uri) {
		return mvc.get().uri(uri).cookie(user.access()).exchange();
	}

	private static void assertFollowState(MvcTestResult result, boolean followedByMe, boolean followsMe) {
		assertThat(result).hasStatusOk().bodyJson().satisfies(json -> {
			assertThat(json).extractingPath("$.followedByMe").isEqualTo(followedByMe);
			assertThat(json).extractingPath("$.followsMe").isEqualTo(followsMe);
		});
	}

	private void insertPost(TestUser user, String content, OffsetDateTime createdAt) {
		jdbc.update("INSERT INTO posts (user_id, content, created_at, updated_at) VALUES (?, ?, ?, ?)",
				user.id(), content, createdAt, createdAt);
	}

	private void follow(TestUser follower, TestUser followed) {
		jdbc.update("INSERT INTO follows (follower_id, followed_id) VALUES (?, ?)", follower.id(), followed.id());
	}

	private static List<String> contents(MvcTestResult result) {
		assertThat(result).hasStatusOk();
		return JsonPath.read(body(result), "$.posts[*].content");
	}

	private static String body(MvcTestResult result) {
		return new String(result.getResponse().getContentAsByteArray(), StandardCharsets.UTF_8);
	}

}
