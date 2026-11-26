package com.trackon.smallhorse.auth;

import java.io.IOException;
import java.util.Map;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.web.authentication.AuthenticationSuccessHandler;
import org.springframework.stereotype.Component;

import com.trackon.smallhorse.user.Provider;
import com.trackon.smallhorse.user.User;
import com.trackon.smallhorse.user.UserService;

/** 소셜 로그인 성공 시 자체 JWT를 HttpOnly 쿠키로 내려주고 프론트로 redirect. */
@Component
public class OAuth2SuccessHandler implements AuthenticationSuccessHandler {

    public static final String COOKIE_NAME = "access_token";

    private final JwtService jwtService;
    private final UserService userService;
    private final String frontendUrl;
    private final boolean secureCookie;

    public OAuth2SuccessHandler(JwtService jwtService, UserService userService,
                                @Value("${app.frontend-url}") String frontendUrl,
                                @Value("${app.jwt.cookie-secure}") boolean secureCookie) {
        this.jwtService = jwtService;
        this.userService = userService;
        this.frontendUrl = frontendUrl;
        this.secureCookie = secureCookie;
    }

    @Override
    public void onAuthenticationSuccess(HttpServletRequest request, HttpServletResponse response,
                                        Authentication authentication) throws IOException {
        OAuth2AuthenticationToken token = (OAuth2AuthenticationToken) authentication;
        Provider provider = Provider.valueOf(token.getAuthorizedClientRegistrationId().toUpperCase());
        Map<String, Object> attrs = token.getPrincipal().getAttributes();

        // 회원 조회, 없으면 생성. JWT subject 는 내부 users.id 를 쓴다.
        User user = userService.loginOrRegister(provider, token.getName(),
                attr(attrs, "email"), attr(attrs, "name"), attr(attrs, "picture"));
        String name = user.getName() == null ? "" : user.getName();

        ResponseCookie cookie = ResponseCookie.from(COOKIE_NAME, jwtService.issue(String.valueOf(user.getId()), name))
                .httpOnly(true)
                .secure(secureCookie)
                .sameSite("Lax")
                .path("/")
                .maxAge(jwtService.getExpiration())
                .build();
        response.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
        // 추가 정보(닉네임·약관 동의)를 아직 입력하지 않은 신규 회원은 가입 화면으로 보낸다.
        response.sendRedirect(frontendUrl + (user.isSignupCompleted() ? "/dashboard" : "/signup"));
    }

    private static String attr(Map<String, Object> attrs, String key) {
        Object value = attrs.get(key);
        return value == null ? null : value.toString();
    }
}
