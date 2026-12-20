package com.trackon.smallhorse.auth;

import java.time.Duration;

import jakarta.servlet.http.HttpServletResponse;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;

import com.trackon.smallhorse.auth.JwtService.SignupClaims;
import com.trackon.smallhorse.user.User;

/** 로그인용 JWT 쿠키와 가입용 임시 JWT 쿠키를 내려주고 지운다. */
@Component
public class AuthCookies {

    /** 로그인 후 API 호출에 쓰는 JWT. 모든 경로로 전송된다. */
    public static final String LOGIN = "access_token";
    /** 신규 회원이 닉네임·약관 동의를 마치기 전까지만 쓰는 임시 JWT. 가입 API 경로로만 전송된다. */
    public static final String SIGNUP = "signup_token";
    static final String SIGNUP_PATH = "/api/users";

    private final JwtService jwtService;
    private final boolean secure;

    public AuthCookies(JwtService jwtService, @Value("${app.jwt.cookie-secure}") boolean secure) {
        this.jwtService = jwtService;
        this.secure = secure;
    }

    public void addLogin(HttpServletResponse response, User user) {
        String name = user.getName() == null ? "" : user.getName();
        String token = jwtService.issue(String.valueOf(user.getId()), name);
        add(response, base(LOGIN, token, "/").maxAge(jwtService.getExpiration()));
    }

    public void addSignup(HttpServletResponse response, SignupClaims claims) {
        add(response, base(SIGNUP, jwtService.issueSignup(claims), SIGNUP_PATH).maxAge(jwtService.getSignupExpiration()));
    }

    public void clearLogin(HttpServletResponse response) {
        add(response, base(LOGIN, "", "/").maxAge(Duration.ZERO));
    }

    public void clearSignup(HttpServletResponse response) {
        add(response, base(SIGNUP, "", SIGNUP_PATH).maxAge(Duration.ZERO));
    }

    private ResponseCookie.ResponseCookieBuilder base(String name, String value, String path) {
        return ResponseCookie.from(name, value).httpOnly(true).secure(secure).sameSite("Lax").path(path);
    }

    private static void add(HttpServletResponse response, ResponseCookie.ResponseCookieBuilder cookie) {
        response.addHeader(HttpHeaders.SET_COOKIE, cookie.build().toString());
    }
}
