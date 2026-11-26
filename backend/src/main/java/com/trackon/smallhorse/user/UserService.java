package com.trackon.smallhorse.user;

import java.util.regex.Pattern;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class UserService {

    /** 한글·영문·숫자·밑줄 2~12자 */
    static final String NICKNAME_REGEX = "^[가-힣A-Za-z0-9_]{2,12}$";
    static final String NICKNAME_MESSAGE = "닉네임은 한글·영문·숫자·밑줄(_) 2~12자로 입력해 주세요.";
    private static final Pattern NICKNAME = Pattern.compile(NICKNAME_REGEX);

    private final UserRepository users;

    public UserService(UserRepository users) {
        this.users = users;
    }

    /** 소셜 로그인 성공 시 회원을 조회하고, 없으면 새로 만든다(가입 완료 전 상태). 로그인 시각과 프로필도 갱신한다. */
    @Transactional
    public User loginOrRegister(Provider provider, String providerId, String email, String name, String profileImageUrl) {
        User user = users.findByProviderAndProviderId(provider, providerId)
                .orElseGet(() -> new User(provider, providerId, email, name, profileImageUrl));
        user.updateFromSocial(email, name, profileImageUrl);
        return users.save(user);
    }

    @Transactional(readOnly = true)
    public User get(long userId) {
        return users.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "회원 정보를 찾을 수 없습니다."));
    }

    /** 닉네임 형식이 올바르고 아직 아무도 쓰지 않는지 */
    @Transactional(readOnly = true)
    public NicknameCheck checkNickname(String nickname) {
        String value = nickname == null ? "" : nickname.trim();
        if (!NICKNAME.matcher(value).matches()) {
            return new NicknameCheck(false, NICKNAME_MESSAGE);
        }
        if (users.existsByNickname(value)) {
            return new NicknameCheck(false, "이미 사용 중인 닉네임입니다.");
        }
        return new NicknameCheck(true, "사용할 수 있는 닉네임입니다.");
    }

    /** 최초 로그인 후 추가 정보(닉네임 + 필수 약관 동의)를 저장해 가입을 완료한다. */
    @Transactional
    public User completeSignup(long userId, String nickname, boolean agreeTerms, boolean agreePrivacy) {
        if (!agreeTerms || !agreePrivacy) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "필수 약관에 모두 동의해 주세요.");
        }
        User user = get(userId);
        if (user.isSignupCompleted()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "이미 가입이 완료된 계정입니다.");
        }
        String value = nickname == null ? "" : nickname.trim();
        NicknameCheck check = checkNickname(value);
        if (!check.available()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, check.message());
        }
        user.completeSignup(value);
        try {
            return users.saveAndFlush(user); // 동시에 같은 닉네임을 저장하면 유니크 제약으로 걸러낸다
        } catch (DataIntegrityViolationException e) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "이미 사용 중인 닉네임입니다.");
        }
    }

    public record NicknameCheck(boolean available, String message) {
    }
}
