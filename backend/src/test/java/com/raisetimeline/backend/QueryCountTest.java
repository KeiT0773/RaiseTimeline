package com.raisetimeline.backend;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
import java.util.List;

import jakarta.servlet.http.Cookie;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import org.springframework.transaction.annotation.Transactional;

import com.jayway.jsonpath.JsonPath;

/**
 * 一覧の API が N+1 になっていないことを確かめる（要件定義書 9.「性能」）。
 * 一覧が 1 件のときと 20 件のときで、SQL の実行回数が同じならよい。
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class QueryCountTest {

	@TestConfiguration
	static class Config {

		@Bean
		QueryCounter queryCounter() {
			return new QueryCounter();
		}

	}

	@Autowired
	private MockMvcTester mvc;

	@Autowired
	private JdbcTemplate jdbc;

	@Autowired
	private QueryCounter queries;

	private TestUser hanako;
	private TestUser taro;

	@BeforeEach
	void setUp() {
		Cookie xsrf = CsrfSupport.fetchToken(mvc);
		hanako = TestUser.signup(mvc, xsrf, "hanako", "山田花子");
		taro = TestUser.signup(mvc, xsrf, "taro", "山田太郎");
	}

	@Test
	void タイムラインのSQLの回数は投稿の件数によらない() {
		assertSameQueryCount("/api/posts", "$.posts[*]", this::insertPostWithReactions);
	}

	@Test
	void プロフィールの投稿一覧のSQLの回数は投稿の件数によらない() {
		assertSameQueryCount("/api/users/taro/posts", "$.posts[*]", this::insertPostWithReactions);
	}

	@Test
	void コメント一覧のSQLの回数はコメントの件数によらない() {
		long postId = insertPost();
		assertSameQueryCount("/api/posts/" + postId + "/comments", "$[*]",
				() -> insertComment(postId));
	}

	/** 1 件のときと 20 件のときで、uri を取得する SQL の回数が同じことを確かめる。 */
	private void assertSameQueryCount(String uri, String items, Runnable insertOne) {
		insertOne.run();
		int one = countQueries(uri, items, 1);
		for (int i = 0; i < 19; i++) {
			insertOne.run();
		}
		assertThat(one).isPositive();
		assertThat(countQueries(uri, items, 20)).isEqualTo(one);
	}

	private int countQueries(String uri, String items, int expectedSize) {
		return queries.during(() -> {
			MvcTestResult result = mvc.get().uri(uri).cookie(hanako.access()).exchange();
			assertThat(result).hasStatusOk();
			String body = new String(result.getResponse().getContentAsByteArray(), StandardCharsets.UTF_8);
			assertThat(JsonPath.<List<Object>>read(body, items)).hasSize(expectedSize);
		});
	}

	private void insertPostWithReactions() {
		long postId = insertPost();
		insertComment(postId);
		jdbc.update("INSERT INTO likes (user_id, post_id) VALUES (?, ?)", hanako.id(), postId);
	}

	private long insertPost() {
		Long id = jdbc.queryForObject("INSERT INTO posts (user_id, content) VALUES (?, '投稿') RETURNING id",
				Long.class, taro.id());
		assertThat(id).isNotNull();
		return id;
	}

	private void insertComment(long postId) {
		jdbc.update("INSERT INTO comments (user_id, post_id, content) VALUES (?, ?, 'コメント')", taro.id(), postId);
	}

}
