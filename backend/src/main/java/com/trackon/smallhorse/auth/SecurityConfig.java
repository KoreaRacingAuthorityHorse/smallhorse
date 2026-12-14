package com.trackon.smallhorse.auth;

import java.nio.charset.StandardCharsets;
import java.util.List;

import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;

import jakarta.servlet.http.Cookie;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.convert.converter.Converter;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.InvalidBearerTokenException;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.oauth2.client.web.DefaultOAuth2AuthorizationRequestResolver;
import org.springframework.security.oauth2.client.web.OAuth2AuthorizationRequestResolver;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.security.oauth2.server.resource.web.BearerTokenResolver;
import org.springframework.security.oauth2.server.resource.web.DefaultBearerTokenResolver;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import com.nimbusds.jose.jwk.source.ImmutableSecret;

@Configuration
@EnableWebSecurity
public class SecurityConfig {

    @Bean
    SecurityFilterChain filterChain(HttpSecurity http, OAuth2SuccessHandler successHandler,
                                    BearerTokenResolver bearerTokenResolver,
                                    OAuth2AuthorizationRequestResolver authorizationRequestResolver) throws Exception {
        http
            .csrf(AbstractHttpConfigurer::disable)   // 쿠키는 SameSite=Lax 사용
            .cors(Customizer.withDefaults())
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(auth -> auth
                .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                .requestMatchers("/api/health", "/oauth2/**", "/login/oauth2/**").permitAll()
                // 오류 응답(404·400 등)은 /error 로 다시 디스패치되므로 열어 두어야 401 로 바뀌지 않는다
                .requestMatchers("/error").permitAll()
                .requestMatchers("/swagger-ui/**", "/swagger-ui.html", "/v3/api-docs/**").permitAll()
                // 경주 데이터 조회(공공데이터)는 로그인 없이 볼 수 있다. 공개 범위를 바꾸려면 여기를 수정.
                .requestMatchers(HttpMethod.GET, "/api/races", "/api/races/**",
                        "/api/jockeys", "/api/jockeys/**", "/api/trainers", "/api/trainers/**",
                        "/api/horses", "/api/horses/**").permitAll()
                // 지난 경주 모의베팅: 경주 뽑기·경주 전 정보·통계는 공개, 결과와 내 구매는 로그인(구매자) 필요
                .requestMatchers(HttpMethod.GET, "/api/past-races/*/reveal", "/api/past-races/purchases/**").authenticated()
                .requestMatchers(HttpMethod.GET, "/api/past-races/**").permitAll()
                // 가입 전(로그인 JWT 없음)에 쓰는 API. signup-info·signup 은 컨트롤러가 가입용 임시 쿠키를 직접 검증한다.
                .requestMatchers(HttpMethod.GET, "/api/users/signup-info", "/api/users/nickname-check").permitAll()
                .requestMatchers(HttpMethod.POST, "/api/users/signup").permitAll()
                .requestMatchers(HttpMethod.POST, "/api/bet-purchases").authenticated()
                .requestMatchers(HttpMethod.GET, "/api/bet-purchases/**").authenticated()
                // 로그아웃은 토큰이 만료됐어도 쿠키를 지울 수 있어야 한다
                .requestMatchers(HttpMethod.POST, "/api/auth/logout").permitAll()
                .anyRequest().authenticated())
            .oauth2Login(o -> o
                .authorizationEndpoint(endpoint -> endpoint.authorizationRequestResolver(authorizationRequestResolver))
                .successHandler(successHandler))
            .oauth2ResourceServer(rs -> rs
                .bearerTokenResolver(bearerTokenResolver)
                .jwt(jwt -> jwt.jwtAuthenticationConverter(loginOnlyConverter())));
        return http.build();
    }

    @Bean
    OAuth2AuthorizationRequestResolver authorizationRequestResolver(ClientRegistrationRepository registrations) {
        DefaultOAuth2AuthorizationRequestResolver resolver =
                new DefaultOAuth2AuthorizationRequestResolver(registrations, "/oauth2/authorization");
        resolver.setAuthorizationRequestCustomizer(builder ->
                builder.additionalParameters(parameters -> parameters.put("prompt", "select_account")));
        return resolver;
    }

    /** 가입용 임시 토큰(purpose=signup)은 로그인 인증으로 받아주지 않는다. */
    private static Converter<Jwt, AbstractAuthenticationToken> loginOnlyConverter() {
        JwtAuthenticationConverter delegate = new JwtAuthenticationConverter();
        return jwt -> {
            if (JwtService.PURPOSE_SIGNUP.equals(jwt.getClaimAsString(JwtService.PURPOSE_CLAIM))) {
                throw new InvalidBearerTokenException("가입용 토큰으로는 로그인 API 를 사용할 수 없습니다.");
            }
            return delegate.convert(jwt);
        };
    }

    /** Authorization 헤더 우선, 없으면 access_token 쿠키에서 JWT를 읽는다. */
    @Bean
    BearerTokenResolver bearerTokenResolver() {
        DefaultBearerTokenResolver headerResolver = new DefaultBearerTokenResolver();
        return request -> {
            String token = headerResolver.resolve(request);
            if (token != null || request.getCookies() == null) {
                return token;
            }
            for (Cookie c : request.getCookies()) {
                if (OAuth2SuccessHandler.COOKIE_NAME.equals(c.getName())) {
                    return c.getValue();
                }
            }
            return null;
        };
    }

    // ---- JWT (HS256). MSA로 분리 시 RS256(공개키 검증)으로 교체 권장 ----

    @Bean
    SecretKey jwtSecretKey(@Value("${app.jwt.secret}") String secret,
                           @Value("${app.jwt.cookie-secure:false}") boolean cookieSecure) {
        byte[] bytes = secret.getBytes(StandardCharsets.UTF_8);
        if (bytes.length < 32) {
            throw new IllegalStateException("app.jwt.secret 은 32바이트 이상이어야 합니다.");
        }
        // application.yaml 의 개발용 기본값은 저장소에 공개돼 있어 누구나 토큰을 만들 수 있다.
        // https 배포(쿠키 secure)에서는 SMALLHORSE_JWT_SECRET 을 반드시 따로 주도록 시작을 막는다.
        if (cookieSecure && secret.startsWith("dev-only-")) {
            throw new IllegalStateException("배포 환경에서는 SMALLHORSE_JWT_SECRET 환경변수로 비밀값을 설정해야 합니다.");
        }
        return new SecretKeySpec(bytes, "HmacSHA256");
    }

    @Bean
    JwtEncoder jwtEncoder(SecretKey jwtSecretKey) {
        return new NimbusJwtEncoder(new ImmutableSecret<>(jwtSecretKey));
    }

    @Bean
    JwtDecoder jwtDecoder(SecretKey jwtSecretKey) {
        return NimbusJwtDecoder.withSecretKey(jwtSecretKey).macAlgorithm(MacAlgorithm.HS256).build();
    }

    // ---- CORS ----

    @Bean
    CorsConfigurationSource corsConfigurationSource(@Value("${app.frontend-url}") String frontendUrl) {
        CorsConfiguration config = new CorsConfiguration();
        config.setAllowedOrigins(List.of(frontendUrl));
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        config.setAllowedHeaders(List.of("*"));
        config.setAllowCredentials(true);
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", config);
        return source;
    }
}
