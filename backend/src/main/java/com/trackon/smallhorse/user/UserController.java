package com.trackon.smallhorse.user;

import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import com.trackon.smallhorse.auth.AuthCookies;
import com.trackon.smallhorse.auth.JwtService;
import com.trackon.smallhorse.auth.JwtService.SignupClaims;
import com.trackon.smallhorse.user.UserService.NicknameCheck;

/**
 * 회원 API.
 * - /me : 로그인(JWT 쿠키) 필요
 * - /signup-info, /signup, /nickname-check : 가입 전이라 로그인 JWT 가 없으므로 permitAll.
 *   대신 signup-info·signup 은 소셜 인증 직후 내려준 가입용 임시 쿠키(signup_token)를 직접 검증한다.
 */
@RestController
@RequestMapping("/api/users")
public class UserController {

    private final UserService service;
    private final JwtService jwtService;
    private final AuthCookies cookies;

    public UserController(UserService service, JwtService jwtService, AuthCookies cookies) {
        this.service = service;
        this.jwtService = jwtService;
        this.cookies = cookies;
    }

    /** 내 정보 */
    @GetMapping("/me")
    public UserResponse me(@AuthenticationPrincipal Jwt jwt) {
        return UserResponse.from(service.get(userId(jwt)));
    }

    /** 가입 화면에 보여줄 소셜 계정 정보(이름·이메일·프로필 이미지). 임시 쿠키가 없거나 만료되면 401. */
    @GetMapping("/signup-info")
    public SignupInfo signupInfo(@CookieValue(name = AuthCookies.SIGNUP, required = false) String signupToken) {
        SignupClaims c = jwtService.parseSignup(signupToken);
        return new SignupInfo(c.email(), c.name(), c.profileImageUrl());
    }

    @GetMapping("/nickname-check")
    public NicknameCheck checkNickname(@RequestParam String nickname) {
        return service.checkNickname(nickname);
    }

    /** 닉네임·약관 동의를 받아 회원을 만들고 곧바로 로그인 처리한다. */
    @PostMapping("/signup")
    public UserResponse signup(@CookieValue(name = AuthCookies.SIGNUP, required = false) String signupToken,
                               @Valid @RequestBody SignupRequest request, HttpServletResponse response) {
        SignupClaims social = jwtService.parseSignup(signupToken);
        User user = service.signup(social, request.nickname(), request.agreeTerms(), request.agreePrivacy());
        cookies.addLogin(response, user);
        cookies.clearSignup(response);
        return UserResponse.from(user);
    }

    /** JWT subject 는 내부 users.id. 숫자가 아니면(예: 예전 형식 토큰) 다시 로그인하도록 401 을 준다. */
    private static long userId(Jwt jwt) {
        try {
            return Long.parseLong(jwt.getSubject());
        } catch (NumberFormatException e) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "다시 로그인해 주세요.");
        }
    }

    public record SignupRequest(
            @NotBlank(message = "닉네임을 입력해 주세요.")
            @Pattern(regexp = UserService.NICKNAME_REGEX, message = UserService.NICKNAME_MESSAGE)
            String nickname,
            @AssertTrue(message = "이용약관에 동의해 주세요.") boolean agreeTerms,
            @AssertTrue(message = "개인정보 수집·이용에 동의해 주세요.") boolean agreePrivacy) {
    }

    public record SignupInfo(String email, String name, String profileImageUrl) {
    }

    public record UserResponse(long id, String email, String name, String nickname, String profileImageUrl,
                               long pointBalance) {
        static UserResponse from(User u) {
            return new UserResponse(u.getId(), u.getEmail(), u.getName(), u.getNickname(),
                    u.getProfileImageUrl(), u.getPointBalance());
        }
    }
}
