package com.trackon.smallhorse.auth;

import jakarta.servlet.http.HttpServletResponse;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthCookies cookies;

    public AuthController(AuthCookies cookies) {
        this.cookies = cookies;
    }

    /**
     * 로그아웃: 로그인·가입용 쿠키를 모두 지운다.
     * JWT 는 서버가 상태를 갖지 않아 이미 복사된 토큰을 무효화하지는 못한다(만료까지 유효). 브라우저의 쿠키만 제거한다.
     */
    @PostMapping("/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void logout(HttpServletResponse response) {
        cookies.clearLogin(response);
        cookies.clearSignup(response);
    }
}
