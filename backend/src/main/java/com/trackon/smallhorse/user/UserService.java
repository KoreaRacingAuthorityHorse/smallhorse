package com.trackon.smallhorse.user;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class UserService {
    private final UserRepository users;

    public UserService(UserRepository users) {
        this.users = users;
    }

    @Transactional
    public User findOrCreateGoogleUser(String providerId, String email, String name, String picture) {
        if (providerId == null || providerId.isBlank() || email == null || email.isBlank()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Google 계정 정보를 확인할 수 없습니다.");
        }
        User user = users.findByProviderAndProviderId(Provider.GOOGLE, providerId)
                .orElseGet(() -> users.save(new User(Provider.GOOGLE, providerId, email, name, picture)));
        if (user.getStatus() != UserStatus.ACTIVE) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "사용할 수 없는 계정입니다.");
        }
        user.updateFromSocial(email, name, picture);
        return user;
    }

    @Transactional(readOnly = true)
    public User getActiveUser(Long id) {
        User user = users.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "계정을 찾을 수 없습니다."));
        if (user.getStatus() != UserStatus.ACTIVE) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "사용할 수 없는 계정입니다.");
        }
        return user;
    }

    @Transactional
    public User setNickname(Long id, String requested) {
        String nickname = requested == null ? "" : requested.strip();
        if (nickname.length() < 2 || nickname.length() > 20 || !nickname.matches("[\\p{L}\\p{N}_-]+")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "닉네임은 2~20자의 한글, 영문, 숫자, _, -만 사용할 수 있습니다.");
        }
        User user = getActiveUser(id);
        if (nickname.equalsIgnoreCase(user.getNickname() == null ? "" : user.getNickname())) return user;
        if (users.existsByNicknameIgnoreCase(nickname)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "이미 사용 중인 닉네임입니다.");
        }
        user.changeNickname(nickname);
        try {
            return users.saveAndFlush(user);
        } catch (DataIntegrityViolationException e) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "이미 사용 중인 닉네임입니다.");
        }
    }
}
