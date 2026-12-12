package com.raisetimeline.backend.post;

import static org.assertj.core.api.Assertions.assertThat;
import static com.raisetimeline.backend.CsrfSupport.withToken;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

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
import com.raisetimeline.backend.auth.token.AuthCookies;

/**
 * タイムライン・投稿の API（API 設計書 4.）のテスト。受け入れ基準は timeline.md 9.・post.md 9.。
 * 実行前に docker compose up -d で PostgreSQL を起動しておく。
 * クラスに @Transactional を付け、登録したユーザー・投稿はテストの終了時にロールバックする。
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class PostControllerTest {

	private static final String PASSWORD = "password123";

	/** 投稿日時を指定して並べるときの基準。 */
	private static final OffsetDateTime BASE = OffsetDateTime.of(2026, 12, 1, 0, 0, 0, 0, ZoneOffset.UTC);

	@Autowired
	private MockMvcTester mvc;

	@Autowired
	private JdbcTemplate jdbc;

	private Cookie xsrf;

	/** ログイン中の利用者（花子）と、他のユーザー（太郎・次郎）。 */
	private User hanako;
	private User taro;
	private User jiro;

	private record User(long id, Cookie access) {
	}

	@BeforeEach
	void setUp() {
		xsrf = CsrfSupport.fetchToken(mvc);
		hanako = signup("hanako", "山田花子");
		taro = signup("taro", "山田太郎");
		jiro = signup("jiro", "山田次郎");
	}

	// --- F-08 投稿作成 -------------------------------------------------------

	@Test
	void 投稿すると201で投稿が返り先頭に表示される() {
		MvcTestResult result = create(hanako, "初投稿です。\nよろしくお願いします。");

		assertThat(result).hasStatus(HttpStatus.CREATED)
				.bodyJson()
				.satisfies(json -> {
					assertThat(json).extractingPath("$.content").isEqualTo("初投稿です。\nよろしくお願いします。");
					assertThat(json).extractingPath("$.author.username").isEqualTo("hanako");
					assertThat(json).extractingPath("$.author.displayName").isEqualTo("山田花子");
					assertThat(json).extractingPath("$.edited").isEqualTo(false);
					assertThat(json).extractingPath("$.mine").isEqualTo(true);
					assertThat(json).extractingPath("$.likesCount").isEqualTo(0);
					assertThat(json).extractingPath("$.commentsCount").isEqualTo(0);
					assertThat(json).extractingPath("$.likedByMe").isEqualTo(false);
				});
		assertThat(result.getResponse().getHeader("Location")).isEqualTo("/api/posts/" + id(result));
		assertThat(contents(timeline(hanako, ""))).containsExactly("初投稿です。\nよろしくお願いします。");
	}

	@Test
	void 投稿日時はUTCのISO8601で返す() {
		assertThat(create(hanako, "こんにちは")).bodyJson().extractingPath("$.createdAt").asString()
				.matches("\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(\\.\\d+)?Z");
	}

	@Test
	void 本文は280文字まで投稿でき281文字は400になる() {
		// 絵文字も 1 文字として数える
		assertThat(create(hanako, "😀".repeat(280))).hasStatus(HttpStatus.CREATED);

		assertThat(create(hanako, "あ".repeat(281))).hasStatus(HttpStatus.BAD_REQUEST)
				.bodyJson()
				.satisfies(json -> {
					assertThat(json).extractingPath("$.errors[0].field").isEqualTo("content");
					assertThat(json).extractingPath("$.errors[0].message").isEqualTo("本文は 280 文字以内にしてください");
				});
	}

	@Test
	void 前後の空白を除いて数え除いた本文を保存する() {
		assertThat(create(hanako, "  " + "あ".repeat(280) + "\n ")).hasStatus(HttpStatus.CREATED)
				.bodyJson().extractingPath("$.content").isEqualTo("あ".repeat(280));
	}

	@Test
	void 空白だけの本文は400で投稿されない() {
		assertThat(create(hanako, " \n　")).hasStatus(HttpStatus.BAD_REQUEST)
				.bodyJson().extractingPath("$.errors[0].message").isEqualTo("本文を入力するか、画像を添付してください");
		assertThat(postCount()).isZero();
	}

	@Test
	void 未ログインでは投稿できない() {
		assertThat(mvc.post().uri("/api/posts").with(withToken(xsrf))
				.contentType(MediaType.APPLICATION_JSON).content("{\"content\": \"x\"}"))
				.hasStatus(HttpStatus.UNAUTHORIZED);
	}

	@Test
	void CSRFのトークンが無い投稿は403になる() {
		assertThat(mvc.post().uri("/api/posts").cookie(hanako.access())
				.contentType(MediaType.APPLICATION_JSON).content("{\"content\": \"x\"}"))
				.hasStatus(HttpStatus.FORBIDDEN);
		assertThat(postCount()).isZero();
	}

	// --- F-05 / F-06 / F-21 タイムライン ------------------------------------

	@Test
	void すべてのタブには全員の投稿が新しい順に並び自分の投稿だけmineになる() {
		insertPost(taro, "太郎 1", BASE.plusMinutes(1));
		insertPost(hanako, "花子 1", BASE.plusMinutes(2));
		insertPost(jiro, "次郎 1", BASE.plusMinutes(3));

		MvcTestResult result = timeline(hanako, "");
		assertThat(contents(result)).containsExactly("次郎 1", "花子 1", "太郎 1");
		assertThat(result).bodyJson().satisfies(json -> {
			assertThat(json).extractingPath("$.posts[0].mine").isEqualTo(false);
			assertThat(json).extractingPath("$.posts[1].mine").isEqualTo(true);
			assertThat(json).extractingPath("$.nextCursor").isNull();
		});
	}

	@Test
	void 投稿が無いときは空の一覧を返す() {
		assertThat(timeline(hanako, "")).hasStatusOk().bodyJson().satisfies(json -> {
			assertThat(json).extractingPath("$.posts").asArray().isEmpty();
			assertThat(json).extractingPath("$.nextCursor").isNull();
			assertThat(json).extractingPath("$.headCursor").isNull();
		});
	}

	@Test
	void 投稿45件を20件ずつ重複なく読み込める() {
		for (int i = 1; i <= 45; i++) {
			insertPost(i % 2 == 0 ? taro : jiro, "投稿 " + i, BASE.plusMinutes(i));
		}

		List<String> all = new ArrayList<>();
		MvcTestResult page1 = timeline(hanako, "");
		all.addAll(contents(page1));
		MvcTestResult page2 = timeline(hanako, "&before=" + nextCursor(page1));
		all.addAll(contents(page2));
		MvcTestResult page3 = timeline(hanako, "&before=" + nextCursor(page2));
		all.addAll(contents(page3));

		assertThat(contents(page1)).hasSize(20).first().isEqualTo("投稿 45");
		assertThat(contents(page2)).hasSize(20);
		assertThat(contents(page3)).hasSize(5).last().isEqualTo("投稿 1");
		assertThat(nextCursor(page3)).isNull();
		assertThat(new HashSet<>(all)).hasSize(45);
	}

	@Test
	void 投稿日時が同じでも投稿IDの順に重複なく読み込める() {
		for (int i = 1; i <= 25; i++) {
			insertPost(taro, "同時 " + i, BASE);
		}

		MvcTestResult page1 = timeline(hanako, "");
		MvcTestResult page2 = timeline(hanako, "&before=" + nextCursor(page1));

		Set<String> all = new HashSet<>(contents(page1));
		all.addAll(contents(page2));
		assertThat(contents(page1).getFirst()).isEqualTo("同時 25");
		assertThat(all).hasSize(25);
	}

	@Test
	void 読み込みの途中で新しい投稿が増えても続きに重複が出ない() {
		for (int i = 1; i <= 25; i++) {
			insertPost(taro, "投稿 " + i, BASE.plusMinutes(i));
		}
		MvcTestResult page1 = timeline(hanako, "");
		insertPost(jiro, "新しい投稿", BASE.plusMinutes(100));

		List<String> page2 = contents(timeline(hanako, "&before=" + nextCursor(page1)));
		assertThat(page2).containsExactly("投稿 5", "投稿 4", "投稿 3", "投稿 2", "投稿 1");
	}

	@Test
	void 続きの基準の投稿が削除されていても続きを取れる() {
		for (int i = 1; i <= 25; i++) {
			insertPost(taro, "投稿 " + i, BASE.plusMinutes(i));
		}
		MvcTestResult page1 = timeline(hanako, "");
		jdbc.update("DELETE FROM posts WHERE content = '投稿 6'");

		assertThat(contents(timeline(hanako, "&before=" + nextCursor(page1)))).first().isEqualTo("投稿 5");
	}

	@Test
	void フォロー中のタブにはフォローしているユーザーと自分の投稿だけが並ぶ() {
		follow(hanako, taro);
		insertPost(taro, "太郎", BASE.plusMinutes(1));
		insertPost(jiro, "次郎", BASE.plusMinutes(2));
		insertPost(hanako, "花子", BASE.plusMinutes(3));

		assertThat(contents(timeline(hanako, "&tab=following"))).containsExactly("花子", "太郎");
	}

	@Test
	void tabがfollowing以外ならすべてとして扱う() {
		insertPost(jiro, "次郎", BASE);

		assertThat(contents(timeline(hanako, "&tab=unknown"))).containsExactly("次郎");
	}

	@Test
	void いいね数とコメント数といいね済みかを返す() {
		long postId = insertPost(taro, "人気の投稿", BASE);
		for (User user : List.of(hanako, taro, jiro)) {
			jdbc.update("INSERT INTO likes (user_id, post_id) VALUES (?, ?)", user.id(), postId);
		}
		for (int i = 0; i < 2; i++) {
			jdbc.update("INSERT INTO comments (user_id, post_id, content) VALUES (?, ?, 'コメント')", jiro.id(), postId);
		}

		assertThat(timeline(hanako, "")).bodyJson().satisfies(json -> {
			assertThat(json).extractingPath("$.posts[0].likesCount").isEqualTo(3);
			assertThat(json).extractingPath("$.posts[0].commentsCount").isEqualTo(2);
			assertThat(json).extractingPath("$.posts[0].likedByMe").isEqualTo(true);
		});
	}

	@Test
	void 形式の正しくないカーソルは400になる() {
		assertThat(timeline(hanako, "&before=abc")).hasStatus(HttpStatus.BAD_REQUEST)
				.bodyJson().extractingPath("$.detail").isEqualTo("要求の形式が正しくありません");
	}

	@Test
	void 未ログインではタイムラインを見られない() {
		assertThat(mvc.get().uri("/api/posts")).hasStatus(HttpStatus.UNAUTHORIZED);
	}

	// --- F-25 新着のお知らせ -------------------------------------------------

	@Test
	void 先頭の投稿より新しい自分以外の投稿の件数を返す() {
		insertPost(taro, "古い投稿", BASE);
		String head = headCursor(timeline(hanako, ""));
		insertPost(taro, "新しい 1", BASE.plusMinutes(1));
		insertPost(jiro, "新しい 2", BASE.plusMinutes(2));
		insertPost(hanako, "自分の投稿", BASE.plusMinutes(3));

		assertThat(newCount(hanako, "&after=" + head)).isEqualTo(2);
	}

	@Test
	void 新着の件数は21で数えるのをやめる() {
		for (int i = 1; i <= 30; i++) {
			insertPost(taro, "投稿 " + i, BASE.plusMinutes(i));
		}

		assertThat(newCount(hanako, "")).isEqualTo(21);
	}

	@Test
	void フォロー中のタブではフォローしていないユーザーの投稿を数えない() {
		follow(hanako, taro);
		insertPost(taro, "古い投稿", BASE);
		String head = headCursor(timeline(hanako, "&tab=following"));
		insertPost(jiro, "次郎", BASE.plusMinutes(1));

		assertThat(newCount(hanako, "&tab=following&after=" + head)).isZero();

		insertPost(taro, "太郎", BASE.plusMinutes(2));
		assertThat(newCount(hanako, "&tab=following&after=" + head)).isEqualTo(1);
	}

	// --- F-09 投稿詳細 ------------------------------------------------------

	@Test
	void 投稿詳細を取得できる() {
		long postId = insertPost(taro, "詳細", BASE);

		assertThat(mvc.get().uri("/api/posts/" + postId).cookie(hanako.access()))
				.hasStatusOk()
				.bodyJson().satisfies(json -> {
					assertThat(json).extractingPath("$.content").isEqualTo("詳細");
					assertThat(json).extractingPath("$.mine").isEqualTo(false);
				});
	}

	@Test
	void 存在しない投稿の詳細は404になる() {
		assertThat(mvc.get().uri("/api/posts/999999999").cookie(hanako.access()))
				.hasStatus(HttpStatus.NOT_FOUND)
				.bodyJson().extractingPath("$.detail").isEqualTo("この投稿は存在しないか、削除されました");
	}

	// --- F-24 投稿編集 ------------------------------------------------------

	@Test
	void 本文を編集すると編集済みになり並び順は変わらない() {
		long first = id(create(hanako, "誤字があります"));
		insertPost(taro, "後の投稿", OffsetDateTime.now(ZoneOffset.UTC).plusMinutes(1));

		assertThat(update(hanako, first, "誤字を直しました")).hasStatusOk()
				.bodyJson().satisfies(json -> {
					assertThat(json).extractingPath("$.content").isEqualTo("誤字を直しました");
					assertThat(json).extractingPath("$.edited").isEqualTo(true);
				});
		assertThat(contents(timeline(hanako, ""))).containsExactly("後の投稿", "誤字を直しました");
	}

	@Test
	void 本文が変わらない編集では編集済みにならない() {
		long postId = id(create(hanako, "そのまま"));

		assertThat(update(hanako, postId, "そのまま")).hasStatusOk()
				.bodyJson().extractingPath("$.edited").isEqualTo(false);
	}

	@Test
	void 編集でも空白だけや281文字は400で変わらない() {
		long postId = id(create(hanako, "元の本文"));

		assertThat(update(hanako, postId, "  ")).hasStatus(HttpStatus.BAD_REQUEST);
		assertThat(update(hanako, postId, "あ".repeat(281))).hasStatus(HttpStatus.BAD_REQUEST);
		assertThat(content(postId)).isEqualTo("元の本文");
	}

	@Test
	void 他人の投稿は編集できず403になる() {
		long postId = insertPost(taro, "太郎の投稿", BASE);

		assertThat(update(hanako, postId, "書き換え")).hasStatus(HttpStatus.FORBIDDEN)
				.bodyJson().extractingPath("$.detail").isEqualTo("この投稿を変更する権限がありません");
		assertThat(content(postId)).isEqualTo("太郎の投稿");
	}

	@Test
	void 削除された投稿の編集は404になる() {
		assertThat(update(hanako, 999999999L, "書き換え")).hasStatus(HttpStatus.NOT_FOUND)
				.bodyJson().extractingPath("$.detail").isEqualTo("この投稿は既に削除されています");
	}

	@Test
	void CSRFのトークンが無い編集は403になる() {
		long postId = id(create(hanako, "元の本文"));

		assertThat(mvc.patch().uri("/api/posts/" + postId).cookie(hanako.access())
				.contentType(MediaType.APPLICATION_JSON).content("{\"content\": \"書き換え\"}"))
				.hasStatus(HttpStatus.FORBIDDEN);
		assertThat(content(postId)).isEqualTo("元の本文");
	}

	// --- F-10 投稿削除 ------------------------------------------------------

	@Test
	void 自分の投稿を削除するといいねとコメントの行も消える() {
		long postId = id(create(hanako, "消す投稿"));
		jdbc.update("INSERT INTO likes (user_id, post_id) VALUES (?, ?)", taro.id(), postId);
		jdbc.update("INSERT INTO comments (user_id, post_id, content) VALUES (?, ?, 'コメント')", taro.id(), postId);

		assertThat(delete(hanako, postId)).hasStatus(HttpStatus.NO_CONTENT);
		assertThat(postCount()).isZero();
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM likes WHERE post_id = ?", Integer.class, postId)).isZero();
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM comments WHERE post_id = ?", Integer.class, postId)).isZero();
	}

	@Test
	void 他人の投稿は削除できず403になる() {
		long postId = insertPost(taro, "太郎の投稿", BASE);

		assertThat(delete(hanako, postId)).hasStatus(HttpStatus.FORBIDDEN);
		assertThat(postCount()).isEqualTo(1);
	}

	@Test
	void 既に削除された投稿の削除は404になる() {
		long postId = id(create(hanako, "消す投稿"));
		delete(hanako, postId);

		assertThat(delete(hanako, postId)).hasStatus(HttpStatus.NOT_FOUND)
				.bodyJson().extractingPath("$.detail").isEqualTo("この投稿は既に削除されています");
	}

	// --- 補助 ----------------------------------------------------------------

	private User signup(String username, String displayName) {
		String json = """
				{"username": "%s", "displayName": "%s", "email": "%s@example.com",
				 "password": "%s", "passwordConfirmation": "%s"}
				""".formatted(username, displayName, username, PASSWORD, PASSWORD);
		MvcTestResult result = mvc.post().uri("/api/auth/signup").with(withToken(xsrf))
				.contentType(MediaType.APPLICATION_JSON).content(json).exchange();
		assertThat(result).hasStatus(HttpStatus.CREATED);
		Cookie access = result.getResponse().getCookie(AuthCookies.ACCESS_TOKEN);
		assertThat(access).isNotNull();
		return new User(id(result), new Cookie(AuthCookies.ACCESS_TOKEN, access.getValue()));
	}

	private MvcTestResult create(User user, String content) {
		return mvc.post().uri("/api/posts").cookie(user.access()).with(withToken(xsrf))
				.contentType(MediaType.APPLICATION_JSON).content(json(content)).exchange();
	}

	private MvcTestResult update(User user, long postId, String content) {
		return mvc.patch().uri("/api/posts/" + postId).cookie(user.access()).with(withToken(xsrf))
				.contentType(MediaType.APPLICATION_JSON).content(json(content)).exchange();
	}

	private MvcTestResult delete(User user, long postId) {
		return mvc.delete().uri("/api/posts/" + postId).cookie(user.access()).with(withToken(xsrf)).exchange();
	}

	/** query は "&tab=following&before=..." の形。 */
	private MvcTestResult timeline(User user, String query) {
		MvcTestResult result = mvc.get().uri("/api/posts?" + query).cookie(user.access()).exchange();
		return result;
	}

	private int newCount(User user, String query) {
		MvcTestResult result = mvc.get().uri("/api/posts/new-count?" + query).cookie(user.access()).exchange();
		assertThat(result).hasStatusOk();
		return JsonPath.<Integer>read(body(result), "$.count");
	}

	/** 投稿日時を指定して登録する（並び順を確かめるため、API を通さずに入れる）。 */
	private long insertPost(User user, String content, OffsetDateTime createdAt) {
		Long id = jdbc.queryForObject(
				"INSERT INTO posts (user_id, content, created_at, updated_at) VALUES (?, ?, ?, ?) RETURNING id",
				Long.class, user.id(), content, createdAt, createdAt);
		assertThat(id).isNotNull();
		return id;
	}

	private void follow(User follower, User followed) {
		jdbc.update("INSERT INTO follows (follower_id, followed_id) VALUES (?, ?)", follower.id(), followed.id());
	}

	private int postCount() {
		Integer count = jdbc.queryForObject("SELECT COUNT(*) FROM posts", Integer.class);
		return count == null ? 0 : count;
	}

	private String content(long postId) {
		return jdbc.queryForObject("SELECT content FROM posts WHERE id = ?", String.class, postId);
	}

	private static List<String> contents(MvcTestResult result) {
		assertThat(result).hasStatusOk();
		return JsonPath.read(body(result), "$.posts[*].content");
	}

	private static String nextCursor(MvcTestResult result) {
		return JsonPath.read(body(result), "$.nextCursor");
	}

	private static String headCursor(MvcTestResult result) {
		return JsonPath.read(body(result), "$.headCursor");
	}

	private static long id(MvcTestResult result) {
		return JsonPath.<Number>read(body(result), "$.id").longValue();
	}

	private static String body(MvcTestResult result) {
		try {
			return result.getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
		} catch (java.io.UnsupportedEncodingException e) {
			throw new IllegalStateException(e);
		}
	}

	/** JSON の文字列にする。テストの本文に含まれる改行だけを \n にする（" や \ は含めない）。 */
	private static String json(String content) {
		return "{\"content\": \"" + content.replace("\n", "\\n") + "\"}";
	}

}
