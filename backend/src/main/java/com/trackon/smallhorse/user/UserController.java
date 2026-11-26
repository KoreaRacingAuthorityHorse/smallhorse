package com.trackon.smallhorse.user;

import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import com.trackon.smallhorse.user.UserService.NicknameCheck;

/** 로그인한 회원 본인 정보와 최초 가입(추가 정보 입력) API. 모두 로그인이 필요하다. */
@RestController
@RequestMapping("/api/users")
public class UserController {

    private final UserService service;

    public UserController(UserService service) {
        this.service = service;
    }

    /** 내 정보. signupCompleted 가 false 면 프론트가 /signup 으로 보낸다. */
    @GetMapping("/me")
    public UserResponse me(@AuthenticationPrincipal Jwt jwt) {
        return UserResponse.from(service.get(userId(jwt)));
    }

    @GetMapping("/nickname-check")
    public NicknameCheck checkNickname(@RequestParam String nickname) {
        return service.checkNickname(nickname);
    }

    @PostMapping("/me/signup")
    public UserResponse signup(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody SignupRequest request) {
        return UserResponse.from(service.completeSignup(
                userId(jwt), request.nickname(), request.agreeTerms(), request.agreePrivacy()));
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

    public record UserResponse(long id, String email, String name, String nickname, String profileImageUrl,
                               long pointBalance, boolean signupCompleted) {
        static UserResponse from(User u) {
            return new UserResponse(u.getId(), u.getEmail(), u.getName(), u.getNickname(),
                    u.getProfileImageUrl(), u.getPointBalance(), u.isSignupCompleted());
        }
    }
}
