package com.trackon.smallhorse.auth;

import java.io.IOException;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.web.authentication.AuthenticationSuccessHandler;
import org.springframework.security.web.authentication.AuthenticationFailureHandler;
import org.springframework.stereotype.Component;

/** 소셜 로그인 성공 시 자체 JWT를 HttpOnly 쿠키로 내려주고 프론트로 redirect. */
@Component
public class OAuth2SuccessHandler implements AuthenticationSuccessHandler, AuthenticationFailureHandler {

    public static final String COOKIE_NAME = "access_token";

    private final JwtService jwtService;
    private final com.trackon.smallhorse.user.UserService userService;
    private final String frontendUrl;
    private final boolean secureCookie;
    private final String sameSite;

    public OAuth2SuccessHandler(JwtService jwtService,
                                com.trackon.smallhorse.user.UserService userService,
                                @Value("${app.frontend-url}") String frontendUrl,
                                @Value("${app.jwt.cookie-secure}") boolean secureCookie,
                                @Value("${app.jwt.cookie-same-site:Lax}") String sameSite) {
        this.jwtService = jwtService;
        this.userService = userService;
        this.frontendUrl = frontendUrl;
        this.secureCookie = secureCookie;
        this.sameSite = sameSite;
    }

    @Override
    public void onAuthenticationSuccess(HttpServletRequest request, HttpServletResponse response,
                                        Authentication authentication) throws IOException {
        OAuth2AuthenticationToken token = (OAuth2AuthenticationToken) authentication;
        var attributes = token.getPrincipal().getAttributes();
        Object rawSubject = attributes.get("sub");
        if (rawSubject == null) throw new OAuth2AuthenticationException("Google 계정 식별자가 없습니다.");
        String email = String.valueOf(attributes.getOrDefault("email", ""));
        String name = String.valueOf(attributes.getOrDefault("name", ""));
        String picture = String.valueOf(attributes.getOrDefault("picture", ""));
        var user = userService.findOrCreateGoogleUser(String.valueOf(rawSubject), email, name,
                picture.isBlank() ? null : picture);

        ResponseCookie cookie = ResponseCookie.from(COOKIE_NAME, jwtService.issue(user.getId().toString(), user.getRole().name()))
                .httpOnly(true)
                .secure(secureCookie)
                .sameSite(sameSite)
                .path("/")
                .maxAge(jwtService.getExpiration())
                .build();
        response.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
        response.sendRedirect(frontendUrl);
    }

    @Override
    public void onAuthenticationFailure(HttpServletRequest request, HttpServletResponse response,
                                        org.springframework.security.core.AuthenticationException exception) throws IOException {
        response.sendRedirect(frontendUrl + "/login?authError=oauth");
    }
}
