package com.raisetimeline.backend.user;

import static com.raisetimeline.backend.CsrfSupport.withToken;
import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;

import jakarta.servlet.http.Cookie;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import org.springframework.transaction.annotation.Transactional;

import com.raisetimeline.backend.CsrfSupport;
import com.raisetimeline.backend.TestUser;

/**
 * プロフィール編集の API（API 設計書 7.3）のテスト。受け入れ基準は profile.md 9.。
 * 実行前に docker compose up -d で PostgreSQL を起動しておく。
 * クラスに @Transactional を付け、登録した行はテストの終了時にロールバックする。
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class MyProfileControllerTest {

	private static final String URI = "/api/me/profile";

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
	void 表示名と自己紹介を前後の空白を除いて更新し他人は変わらない() {
		assertThat(update("  はなこ ", " 一行目\\n<b>二行目</b> ")).hasStatusOk().bodyJson().satisfies(json -> {
			assertThat(json).extractingPath("$.username").isEqualTo("hanako");
			assertThat(json).extractingPath("$.displayName").isEqualTo("はなこ");
			assertThat(json).extractingPath("$.bio").isEqualTo("一行目\n<b>二行目</b>");
			assertThat(json).extractingPath("$.me").isEqualTo(true);
		});

		assertThat(mvc.get().uri("/api/auth/me").cookie(hanako.access()))
				.bodyJson().extractingPath("$.displayName").isEqualTo("はなこ");
		assertThat(user(taro)).containsEntry("display_name", "山田太郎").containsEntry("bio", null);
	}

	@Test
	void 投稿の表示名も変わる() {
		jdbc.update("INSERT INTO posts (user_id, content) VALUES (?, '花子の投稿')", hanako.id());

		update("はなこ", "");

		assertThat(mvc.get().uri("/api/posts").cookie(taro.access()))
				.bodyJson().extractingPath("$.posts[0].author.displayName").isEqualTo("はなこ");
	}

	@Test
	void 空白だけの自己紹介は未設定になる() {
		update("山田花子", "自己紹介");
		assertThat(user(hanako)).containsEntry("bio", "自己紹介");

		assertThat(update("山田花子", " \\n ")).hasStatusOk().bodyJson().extractingPath("$.bio").isNull();
		assertThat(user(hanako)).containsEntry("bio", null);
	}

	@Test
	void 表示名30文字と自己紹介160文字までは更新できる() {
		// 絵文字も 1 文字として数える
		assertThat(update("😀".repeat(30), "😀".repeat(160))).hasStatusOk();
	}

	@Test
	void 制約に合わない値は400で何も変わらない() {
		assertInvalid(update("あ".repeat(31), "変えない"), "displayName", "表示名は 30 文字以内にしてください");
		assertInvalid(update(" 　", "変えない"), "displayName", "表示名を入力してください");
		assertInvalid(update("変えない", "あ".repeat(161)), "bio", "自己紹介は 160 文字以内にしてください");

		assertThat(user(hanako)).containsEntry("display_name", "山田花子").containsEntry("bio", null);
	}

	@Test
	void ユーザー名やIDを送っても無視して本人だけを更新する() {
		String json = """
				{"id": %d, "username": "taro", "displayName": "はなこ", "bio": ""}
				""".formatted(taro.id());

		assertThat(send(json)).hasStatusOk().bodyJson().extractingPath("$.username").isEqualTo("hanako");
		assertThat(user(taro)).containsEntry("display_name", "山田太郎").containsEntry("username", "taro");
	}

	@Test
	void 未ログインは401でCSRFのトークンが無ければ403になる() {
		String json = "{\"displayName\": \"はなこ\", \"bio\": \"\"}";

		assertThat(mvc.patch().uri(URI).with(withToken(xsrf)).contentType(MediaType.APPLICATION_JSON).content(json))
				.hasStatus(HttpStatus.UNAUTHORIZED);
		assertThat(mvc.patch().uri(URI).cookie(hanako.access()).contentType(MediaType.APPLICATION_JSON).content(json))
				.hasStatus(HttpStatus.FORBIDDEN);
		assertThat(user(hanako)).containsEntry("display_name", "山田花子");
	}

	/** 花子のプロフィールを更新する。値は JSON の文字列の中身（改行は \\n と書く）。 */
	private MvcTestResult update(String displayName, String bio) {
		return send("{\"displayName\": \"" + displayName + "\", \"bio\": \"" + bio + "\"}");
	}

	private MvcTestResult send(String json) {
		return mvc.patch().uri(URI).cookie(hanako.access()).with(withToken(xsrf))
				.contentType(MediaType.APPLICATION_JSON).content(json).exchange();
	}

	private static void assertInvalid(MvcTestResult result, String field, String message) {
		assertThat(result).hasStatus(HttpStatus.BAD_REQUEST).bodyJson().satisfies(json -> {
			assertThat(json).extractingPath("$.errors[0].field").isEqualTo(field);
			assertThat(json).extractingPath("$.errors[0].message").isEqualTo(message);
		});
	}

	private Map<String, Object> user(TestUser user) {
		return jdbc.queryForMap("SELECT username, display_name, bio FROM users WHERE id = ?", user.id());
	}

}
