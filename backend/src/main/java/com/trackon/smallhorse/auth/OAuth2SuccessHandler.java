package com.trackon.smallhorse.auth;

import java.io.IOException;
import java.util.Map;
import java.util.Optional;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.web.authentication.AuthenticationSuccessHandler;
import org.springframework.stereotype.Component;

import com.trackon.smallhorse.auth.JwtService.SignupClaims;
import com.trackon.smallhorse.user.Provider;
import com.trackon.smallhorse.user.User;
import com.trackon.smallhorse.user.UserService;

/**
 * 소셜 로그인 성공 처리.
 * - 이미 가입한 회원: 로그인 JWT 쿠키를 내려주고 대시보드로 보낸다.
 * - 신규: DB 에 저장하지 않고 가입용 임시 JWT 쿠키만 내려주고 /signup 으로 보낸다.
 *   닉네임·약관 동의를 마치는 순간(POST /api/users/signup)에 비로소 회원 행이 만들어진다.
 */
@Component
public class OAuth2SuccessHandler implements AuthenticationSuccessHandler {

    public static final String COOKIE_NAME = AuthCookies.LOGIN;

    private final UserService userService;
    private final AuthCookies cookies;
    private final String frontendUrl;

    public OAuth2SuccessHandler(UserService userService, AuthCookies cookies,
                                @Value("${app.frontend-url}") String frontendUrl) {
        this.userService = userService;
        this.cookies = cookies;
        this.frontendUrl = frontendUrl;
    }

    @Override
    public void onAuthenticationSuccess(HttpServletRequest request, HttpServletResponse response,
                                        Authentication authentication) throws IOException {
        OAuth2AuthenticationToken token = (OAuth2AuthenticationToken) authentication;
        Provider provider = Provider.valueOf(token.getAuthorizedClientRegistrationId().toUpperCase());
        Map<String, Object> attrs = token.getPrincipal().getAttributes();
        String email = attr(attrs, "email");
        String name = attr(attrs, "name");
        String picture = attr(attrs, "picture");

        Optional<User> member = userService.loginIfMember(provider, token.getName(), email, name, picture);
        if (member.isPresent()) {
            cookies.addLogin(response, member.get());
            response.sendRedirect(frontendUrl + "/auth/complete");
            return;
        }
        if (email == null) {
            // 이메일은 필수 정보다. 동의하지 않았거나 제공되지 않으면 가입을 진행할 수 없다.
            response.sendRedirect(frontendUrl + "/login?error=email");
            return;
        }
        cookies.addSignup(response, new SignupClaims(provider, token.getName(), email, name, picture));
        response.sendRedirect(frontendUrl + "/signup");
    }

    private static String attr(Map<String, Object> attrs, String key) {
        Object value = attrs.get(key);
        return value == null ? null : value.toString();
    }
}
