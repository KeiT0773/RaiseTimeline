package com.raisetimeline.backend;

import static com.raisetimeline.backend.CsrfSupport.withToken;
import static org.assertj.core.api.Assertions.assertThat;

import jakarta.servlet.http.Cookie;

import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

import com.jayway.jsonpath.JsonPath;
import com.raisetimeline.backend.auth.token.AuthCookies;

/**
 * テストで使う、ログイン中の利用者。
 *
 * @param id     ユーザー ID
 * @param access アクセストークンの Cookie。要求に付けるとこの利用者としてログインした状態になる
 */
public record TestUser(long id, Cookie access) {

	private static final String PASSWORD = "password123";

	/** 新規登録の API で利用者を作る。 */
	public static TestUser signup(MockMvcTester mvc, Cookie xsrf, String username, String displayName) {
		String json = """
				{"username": "%s", "displayName": "%s", "email": "%s@example.com",
				 "password": "%s", "passwordConfirmation": "%s"}
				""".formatted(username, displayName, username, PASSWORD, PASSWORD);
		MvcTestResult result = mvc.post().uri("/api/auth/signup").with(withToken(xsrf))
				.contentType(MediaType.APPLICATION_JSON).content(json).exchange();
		assertThat(result).hasStatus(HttpStatus.CREATED);
		Cookie access = result.getResponse().getCookie(AuthCookies.ACCESS_TOKEN);
		assertThat(access).isNotNull();
		long id = JsonPath.<Number>read(new String(result.getResponse().getContentAsByteArray(),
				java.nio.charset.StandardCharsets.UTF_8), "$.id").longValue();
		return new TestUser(id, new Cookie(AuthCookies.ACCESS_TOKEN, access.getValue()));
	}

}
