package com.trackon.smallhorse.auth;

import java.time.Instant;
import java.util.Map;

import com.trackon.smallhorse.user.User;
import com.trackon.smallhorse.user.UserService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api")
public class AuthController {
    private final UserService users;
    private final boolean secureCookie;
    private final String sameSite;

    public AuthController(UserService users,
                          @Value("${app.jwt.cookie-secure}") boolean secureCookie,
                          @Value("${app.jwt.cookie-same-site:Lax}") String sameSite) {
        this.users = users;
        this.secureCookie = secureCookie;
        this.sameSite = sameSite;
    }

    @GetMapping("/health")
    public Map<String, String> health() { return Map.of("status", "ok"); }

    @GetMapping("/csrf")
    public Map<String, String> csrf(CsrfToken token) { return Map.of("token", token.getToken()); }

    @GetMapping("/me")
    public UserResponse me(@AuthenticationPrincipal Jwt jwt) {
        return UserResponse.from(users.getActiveUser(userId(jwt)));
    }

    @PatchMapping("/me/nickname")
    public UserResponse nickname(@AuthenticationPrincipal Jwt jwt, @RequestBody NicknameRequest request) {
        return UserResponse.from(users.setNickname(userId(jwt), request.nickname()));
    }

    @PostMapping("/auth/logout")
    public Map<String, String> logout(HttpServletRequest request, HttpServletResponse response) {
        ResponseCookie expired = ResponseCookie.from(OAuth2SuccessHandler.COOKIE_NAME, "")
                .httpOnly(true).secure(secureCookie).sameSite(sameSite).path("/").maxAge(0).build();
        response.addHeader(HttpHeaders.SET_COOKIE, expired.toString());
        String csrf = cookie(request, "XSRF-TOKEN");
        if (csrf != null) {
            response.addHeader(HttpHeaders.SET_COOKIE, ResponseCookie.from("XSRF-TOKEN", "")
                    .secure(secureCookie).sameSite(sameSite).path("/").maxAge(0).build().toString());
        }
        return Map.of("status", "logged_out");
    }

    private static Long userId(Jwt jwt) {
        try { return Long.valueOf(jwt.getSubject()); }
        catch (RuntimeException e) { throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "인증 정보가 올바르지 않습니다."); }
    }

    private static String cookie(HttpServletRequest request, String name) {
        if (request.getCookies() == null) return null;
        for (var cookie : request.getCookies()) if (name.equals(cookie.getName())) return cookie.getValue();
        return null;
    }

    public record NicknameRequest(String nickname) { }
    public record UserResponse(Long id, String provider, String email, String name, String nickname,
                               String profileImageUrl, String role, String status, long pointBalance,
                               Instant createdAt, Instant lastLoginAt) {
        static UserResponse from(User user) {
            return new UserResponse(user.getId(), user.getProvider().name(), user.getEmail(), user.getName(),
                    user.getNickname(), user.getProfileImageUrl(), user.getRole().name(), user.getStatus().name(),
                    user.getPointBalance(), user.getCreatedAt(), user.getLastLoginAt());
        }
    }
}
