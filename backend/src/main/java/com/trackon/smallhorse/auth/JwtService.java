package com.trackon.smallhorse.auth;

import java.time.Duration;
import java.time.Instant;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import com.trackon.smallhorse.user.Provider;

/** 우리 서버가 발급하는 JWT 생성·검증. 로그인용 access token 과 가입용 임시 token 두 종류가 있다. */
@Service
public class JwtService {

    /** 가입용 임시 토큰을 구분하는 claim. 로그인 API 인증에는 이 토큰을 받아주지 않는다. */
    public static final String PURPOSE_CLAIM = "purpose";
    public static final String PURPOSE_SIGNUP = "signup";

    private final JwtEncoder encoder;
    private final JwtDecoder decoder;
    private final Duration expiration;
    private final Duration signupExpiration;

    public JwtService(JwtEncoder encoder, JwtDecoder decoder,
                      @Value("${app.jwt.expiration-minutes}") long expirationMinutes,
                      @Value("${app.jwt.signup-expiration-minutes:30}") long signupExpirationMinutes) {
        this.encoder = encoder;
        this.decoder = decoder;
        this.expiration = Duration.ofMinutes(expirationMinutes);
        this.signupExpiration = Duration.ofMinutes(signupExpirationMinutes);
    }

    public Duration getExpiration() {
        return expiration;
    }

    public Duration getSignupExpiration() {
        return signupExpiration;
    }

    public String issue(String subject, String name) {
        Instant now = Instant.now();
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer("smallhorse")
                .subject(subject)
                .issuedAt(now)
                .expiresAt(now.plus(expiration))
                .claim("name", name)
                .build();
        return encode(claims);
    }

    /** 소셜 인증은 끝났지만 아직 가입(닉네임·약관 동의)을 마치지 않은 사람에게 주는 임시 토큰. DB 에는 아무것도 저장하지 않는다. */
    public String issueSignup(SignupClaims c) {
        Instant now = Instant.now();
        JwtClaimsSet.Builder builder = JwtClaimsSet.builder()
                .issuer("smallhorse")
                .subject(c.providerId())
                .issuedAt(now)
                .expiresAt(now.plus(signupExpiration))
                .claim(PURPOSE_CLAIM, PURPOSE_SIGNUP)
                .claim("provider", c.provider().name())
                .claim("email", c.email());
        if (c.name() != null) builder.claim("name", c.name());
        if (c.profileImageUrl() != null) builder.claim("picture", c.profileImageUrl());
        return encode(builder.build());
    }

    /** 가입용 임시 토큰을 검증해 소셜 정보를 꺼낸다. 없거나 만료·위조·용도 불일치면 401. */
    public SignupClaims parseSignup(String token) {
        if (token == null || token.isBlank()) {
            throw unauthorized();
        }
        Jwt jwt;
        try {
            jwt = decoder.decode(token);
        } catch (JwtException e) {
            throw unauthorized();
        }
        if (!PURPOSE_SIGNUP.equals(jwt.getClaimAsString(PURPOSE_CLAIM))) {
            throw unauthorized();
        }
        return new SignupClaims(Provider.valueOf(jwt.getClaimAsString("provider")), jwt.getSubject(),
                jwt.getClaimAsString("email"), jwt.getClaimAsString("name"), jwt.getClaimAsString("picture"));
    }

    private String encode(JwtClaimsSet claims) {
        JwsHeader header = JwsHeader.with(MacAlgorithm.HS256).build();
        return encoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue();
    }

    private static ResponseStatusException unauthorized() {
        return new ResponseStatusException(HttpStatus.UNAUTHORIZED, "가입 정보가 만료되었습니다. 다시 로그인해 주세요.");
    }

    /** 가입 전 임시로 들고 있는 소셜 계정 정보 */
    public record SignupClaims(Provider provider, String providerId, String email, String name, String profileImageUrl) {
    }
}
