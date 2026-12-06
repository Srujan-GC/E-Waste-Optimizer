package com.ecoward.controller;

import com.ecoward.model.UserAccount;
import com.ecoward.repository.UserAccountRepository;
import com.ecoward.security.TokenService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private final UserAccountRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final TokenService tokenService;

    public AuthController(
            UserAccountRepository userRepository,
            PasswordEncoder passwordEncoder,
            TokenService tokenService) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.tokenService = tokenService;
    }

    @GetMapping("/admin-exists")
    public Map<String, Boolean> adminExists() {
        return Map.of("exists", userRepository.countByRole("ADMIN") > 0);
    }

    @PostMapping("/setup-admin")
    public ResponseEntity<Map<String, Object>> setupAdmin(@Valid @RequestBody RegisterRequest req) {
        if (userRepository.countByRole("ADMIN") > 0) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of("message", "An admin account already exists. Please sign in."));
        }
        if (userRepository.findByEmailIgnoreCase(req.email().trim()).isPresent()) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of("message", "An account with this email already exists."));
        }

        UserAccount admin = new UserAccount();
        admin.setFullName(req.fullName().trim());
        admin.setEmail(req.email().trim().toLowerCase());
        admin.setPasswordHash(passwordEncoder.encode(req.password()));
        admin.setWardName(req.wardName() != null && !req.wardName().isBlank() ? req.wardName().trim() : "Bengaluru Central");
        admin.setRole("ADMIN");
        admin.setPoints(0);
        UserAccount saved = userRepository.save(admin);

        String token = tokenService.issueToken(saved.getId(), saved.getEmail(), saved.getRole());
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                "token", token,
                "user", toUserView(saved)
        ));
    }

    @PostMapping("/register")
    public ResponseEntity<Map<String, Object>> register(@Valid @RequestBody RegisterRequest req) {
        if (userRepository.findByEmailIgnoreCase(req.email()).isPresent()) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of("message", "An account with this email already exists."));
        }

        UserAccount user = new UserAccount();
        user.setFullName(req.fullName().trim());
        user.setEmail(req.email().trim().toLowerCase());
        user.setPasswordHash(passwordEncoder.encode(req.password()));
        if (req.wardName() != null && !req.wardName().isBlank()) {
            user.setWardName(req.wardName().trim());
        }
        UserAccount saved = userRepository.save(user);

        String token = tokenService.issueToken(saved.getId(), saved.getEmail(), saved.getRole());
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                "token", token,
                "user", toUserView(saved)
        ));
    }

    @PostMapping("/login")
    public ResponseEntity<Map<String, Object>> login(@Valid @RequestBody LoginRequest req) {
        UserAccount user = userRepository.findByEmailIgnoreCase(req.email().trim()).orElse(null);
        if (user == null || !passwordEncoder.matches(req.password(), user.getPasswordHash())) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "Invalid email or password."));
        }

        String token = tokenService.issueToken(user.getId(), user.getEmail(), user.getRole());
        return ResponseEntity.ok(Map.of(
                "token", token,
                "user", toUserView(user)
        ));
    }

    @GetMapping("/me")
    public ResponseEntity<Map<String, Object>> me(Authentication auth) {
        if (auth == null || !(auth.getPrincipal() instanceof Long userId)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "Not authenticated."));
        }
        UserAccount user = userRepository.findById(userId).orElse(null);
        if (user == null) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("message", "User not found."));
        }
        return ResponseEntity.ok(toUserView(user));
    }

    private Map<String, Object> toUserView(UserAccount u) {
        return Map.of(
                "id", u.getId(),
                "fullName", u.getFullName(),
                "email", u.getEmail(),
                "wardName", u.getWardName(),
                "points", u.getPoints(),
                "role", u.getRole()
        );
    }

    public record RegisterRequest(
            @NotBlank String fullName,
            @NotBlank @Email String email,
            @NotBlank @Size(min = 8) String password,
            String wardName) {}

    public record LoginRequest(
            @NotBlank @Email String email,
            @NotBlank String password) {}
}
