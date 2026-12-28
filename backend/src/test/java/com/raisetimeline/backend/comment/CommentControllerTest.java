package com.raisetimeline.backend.comment;

import static com.raisetimeline.backend.CsrfSupport.withToken;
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
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import org.springframework.transaction.annotation.Transactional;

import com.jayway.jsonpath.JsonPath;
import com.raisetimeline.backend.CsrfSupport;
import com.raisetimeline.backend.TestUser;

/**
 * コメントの API（API 設計書 6.）のテスト。受け入れ基準は comment.md 9.。
 * 実行前に docker compose up -d で PostgreSQL を起動しておく。
 * クラスに @Transactional を付け、登録した行はテストの終了時にロールバックする。
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class CommentControllerTest {

	private static final long MISSING = 999999999L;
	private static final OffsetDateTime BASE = OffsetDateTime.of(2026, 12, 1, 0, 0, 0, 0, ZoneOffset.UTC);

	@Autowired
	private MockMvcTester mvc;

	@Autowired
	private JdbcTemplate jdbc;

	private Cookie xsrf;
	private TestUser hanako;
	private TestUser taro;
	private TestUser jiro;
	/** 太郎の投稿。 */
	private long postId;

	@BeforeEach
	void setUp() {
		xsrf = CsrfSupport.fetchToken(mvc);
		hanako = TestUser.signup(mvc, xsrf, "hanako", "山田花子");
		taro = TestUser.signup(mvc, xsrf, "taro", "山田太郎");
		jiro = TestUser.signup(mvc, xsrf, "jiro", "山田次郎");
		postId = insert("INSERT INTO posts (user_id, content) VALUES (?, '太郎の投稿') RETURNING id", taro.id());
	}

	// --- F-11 コメント作成 ----------------------------------------------------

	@Test
	void コメントすると201でコメントが返り投稿のコメント数が増える() {
		assertThat(create(hanako, postId, "  一行目\\n二行目 ")).hasStatus(HttpStatus.CREATED)
				.bodyJson().satisfies(json -> {
					assertThat(json).extractingPath("$.content").isEqualTo("一行目\n二行目");
					assertThat(json).extractingPath("$.author.username").isEqualTo("hanako");
					assertThat(json).extractingPath("$.author.displayName").isEqualTo("山田花子");
					assertThat(json).extractingPath("$.mine").isEqualTo(true);
					assertThat(json).extractingPath("$.createdAt").asString().endsWith("Z");
				});
		assertThat(mvc.get().uri("/api/posts/" + postId).cookie(hanako.access()))
				.bodyJson().extractingPath("$.commentsCount").isEqualTo(1);
	}

	@Test
	void コメントは280文字まで作成でき281文字は400になる() {
		// 絵文字も 1 文字として数える
		assertThat(create(hanako, postId, "😀".repeat(280))).hasStatus(HttpStatus.CREATED);

		assertInvalid(create(hanako, postId, "あ".repeat(281)), "コメントは 280 文字以内にしてください");
		assertThat(commentCount()).isEqualTo(1);
	}

	@Test
	void 空白だけのコメントは400で保存されない() {
		assertInvalid(create(hanako, postId, " \\n　"), "コメントを入力してください");
		assertThat(commentCount()).isZero();
	}

	@Test
	void 存在しない投稿へのコメントは404になる() {
		assertThat(create(hanako, MISSING, "こんにちは")).hasStatus(HttpStatus.NOT_FOUND)
				.bodyJson().extractingPath("$.detail").isEqualTo("この投稿は存在しないか、削除されました");
	}

	// --- F-12 コメント一覧 ----------------------------------------------------

	@Test
	void 一覧は古い順に並び自分のコメントだけmineになる() {
		insertComment(jiro, "3 番目", BASE.plusMinutes(3));
		insertComment(hanako, "1 番目", BASE.plusMinutes(1));
		insertComment(taro, "2 番目", BASE.plusMinutes(2));
		// 同じ日時なら先に登録した方が上
		insertComment(taro, "4 番目", BASE.plusMinutes(3));

		MvcTestResult result = list(hanako, postId);
		assertThat(result).hasStatusOk();
		assertThat(JsonPath.<List<String>>read(body(result), "$[*].content"))
				.containsExactly("1 番目", "2 番目", "3 番目", "4 番目");
		assertThat(JsonPath.<List<Boolean>>read(body(result), "$[*].mine")).containsExactly(true, false, false, false);
	}

	@Test
	void 他の投稿のコメントは含まずコメントが無ければ空の一覧を返す() {
		long other = insert("INSERT INTO posts (user_id, content) VALUES (?, '別の投稿') RETURNING id", taro.id());
		insertComment(hanako, "太郎の投稿へ", BASE);

		assertThat(list(hanako, other)).hasStatusOk().bodyJson().extractingPath("$").asArray().isEmpty();
	}

	@Test
	void 存在しない投稿の一覧は404になる() {
		assertThat(list(hanako, MISSING)).hasStatus(HttpStatus.NOT_FOUND);
	}

	// --- F-13 コメント削除 ----------------------------------------------------

	@Test
	void 自分のコメントを削除できもう一度削除すると404になる() {
		long id = insertComment(hanako, "消すコメント", BASE);

		assertThat(delete(hanako, id)).hasStatus(HttpStatus.NO_CONTENT);
		assertThat(commentCount()).isZero();
		assertThat(delete(hanako, id)).hasStatus(HttpStatus.NOT_FOUND)
				.bodyJson().extractingPath("$.detail").isEqualTo("このコメントは既に削除されています");
	}

	@Test
	void 他人のコメントは投稿者でも削除できず403になる() {
		long id = insertComment(hanako, "花子のコメント", BASE);

		for (TestUser user : List.of(taro, jiro)) {
			assertThat(delete(user, id)).hasStatus(HttpStatus.FORBIDDEN)
					.bodyJson().extractingPath("$.detail").isEqualTo("このコメントを削除する権限がありません");
		}
		assertThat(commentCount()).isEqualTo(1);
	}

	// --- 認証・CSRF ----------------------------------------------------------

	@Test
	void 未ログインでは一覧も作成も削除もできない() {
		long id = insertComment(hanako, "花子のコメント", BASE);

		assertThat(mvc.get().uri(uri(postId))).hasStatus(HttpStatus.UNAUTHORIZED);
		assertThat(mvc.post().uri(uri(postId)).with(withToken(xsrf))
				.contentType(MediaType.APPLICATION_JSON).content("{\"content\": \"x\"}"))
				.hasStatus(HttpStatus.UNAUTHORIZED);
		assertThat(mvc.delete().uri("/api/comments/" + id).with(withToken(xsrf))).hasStatus(HttpStatus.UNAUTHORIZED);
	}

	@Test
	void CSRFのトークンが無い作成と削除は403になる() {
		long id = insertComment(hanako, "花子のコメント", BASE);

		assertThat(mvc.post().uri(uri(postId)).cookie(hanako.access())
				.contentType(MediaType.APPLICATION_JSON).content("{\"content\": \"x\"}"))
				.hasStatus(HttpStatus.FORBIDDEN);
		assertThat(mvc.delete().uri("/api/comments/" + id).cookie(hanako.access())).hasStatus(HttpStatus.FORBIDDEN);
		assertThat(commentCount()).isEqualTo(1);
	}

	// --- 補助 ----------------------------------------------------------------

	private static String uri(long id) {
		return "/api/posts/" + id + "/comments";
	}

	private MvcTestResult list(TestUser user, long id) {
		return mvc.get().uri(uri(id)).cookie(user.access()).exchange();
	}

	/** content は JSON の文字列の中身（改行は \\n と書く）。 */
	private MvcTestResult create(TestUser user, long id, String content) {
		return mvc.post().uri(uri(id)).cookie(user.access()).with(withToken(xsrf))
				.contentType(MediaType.APPLICATION_JSON).content("{\"content\": \"" + content + "\"}").exchange();
	}

	private MvcTestResult delete(TestUser user, long id) {
		return mvc.delete().uri("/api/comments/" + id).cookie(user.access()).with(withToken(xsrf)).exchange();
	}

	private static void assertInvalid(MvcTestResult result, String message) {
		assertThat(result).hasStatus(HttpStatus.BAD_REQUEST).bodyJson().satisfies(json -> {
			assertThat(json).extractingPath("$.errors[0].field").isEqualTo("content");
			assertThat(json).extractingPath("$.errors[0].message").isEqualTo(message);
		});
	}

	/** 日時を指定して登録する（並び順を確かめるため、API を通さずに入れる）。 */
	private long insertComment(TestUser user, String content, OffsetDateTime createdAt) {
		return insert("INSERT INTO comments (user_id, post_id, content, created_at) VALUES (?, ?, ?, ?) RETURNING id",
				user.id(), postId, content, createdAt);
	}

	private long insert(String sql, Object... args) {
		Long id = jdbc.queryForObject(sql, Long.class, args);
		assertThat(id).isNotNull();
		return id;
	}

	private int commentCount() {
		Integer count = jdbc.queryForObject("SELECT COUNT(*) FROM comments WHERE post_id = ?", Integer.class, postId);
		return count == null ? 0 : count;
	}

	private static String body(MvcTestResult result) {
		return new String(result.getResponse().getContentAsByteArray(), StandardCharsets.UTF_8);
	}

}
