package com.trackon.smallhorse.user;

import java.util.Optional;
import java.util.regex.Pattern;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import com.trackon.smallhorse.auth.JwtService.SignupClaims;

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

    /**
     * 이미 가입을 마친 회원이면 프로필·로그인 시각을 갱신해 돌려준다. 신규이거나 가입을 마치지 않은 행이면 비어 있다.
     * 신규 회원은 여기서 저장하지 않는다(동의 전에 개인정보를 저장하지 않기 위해).
     */
    @Transactional
    public Optional<User> loginIfMember(Provider provider, String providerId, String email, String name, String profileImageUrl) {
        return users.findByProviderAndProviderId(provider, providerId)
                .filter(User::isSignupCompleted)
                .map(user -> {
                    user.updateFromSocial(email, name, profileImageUrl);
                    return user;
                });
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

    /** 닉네임과 필수 약관 동의를 받아 회원을 만든다. 이 시점에 처음으로 users 에 저장된다. */
    @Transactional
    public User signup(SignupClaims social, String nickname, boolean agreeTerms, boolean agreePrivacy) {
        if (!agreeTerms || !agreePrivacy) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "필수 약관에 모두 동의해 주세요.");
        }
        String value = nickname == null ? "" : nickname.trim();
        NicknameCheck check = checkNickname(value);
        if (!check.available()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, check.message());
        }
        // 예전 방식으로 가입 전에 만들어진 미완료 행이 있으면 이어서 완료 처리한다.
        User user = users.findByProviderAndProviderId(social.provider(), social.providerId())
                .orElseGet(() -> new User(social.provider(), social.providerId(), social.email(),
                        social.name(), social.profileImageUrl()));
        if (user.isSignupCompleted()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "이미 가입된 계정입니다. 로그인해 주세요.");
        }
        user.updateFromSocial(social.email(), social.name(), social.profileImageUrl());
        user.completeSignup(value);
        // 신규 계정은 승인된 초기 지급 정책이 정해지지 않아 0P로 시작한다.
        try {
            return users.saveAndFlush(user); // 동시에 같은 닉네임·계정으로 가입하면 유니크 제약으로 걸러낸다
        } catch (DataIntegrityViolationException e) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "이미 사용 중인 닉네임이거나 가입된 계정입니다.");
        }
    }

    public record NicknameCheck(boolean available, String message) {
    }
}
