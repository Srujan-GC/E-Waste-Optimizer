package com.ecoward.controller;

import com.ecoward.model.UserAccount;
import com.ecoward.repository.UserAccountRepository;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/rewards")
public class RewardsController {
    private final UserAccountRepository userRepository;

    public RewardsController(UserAccountRepository userRepository) {
        this.userRepository = userRepository;
    }

    @GetMapping("/leaderboard")
    public List<Map<String, Object>> leaderboard() {
        List<UserAccount> top = userRepository.findTop10ByRoleOrderByPointsDesc("RESIDENT");
        return top.stream()
                .map(u -> Map.<String, Object>of(
                        "resident", u.getFullName(),
                        "ward", u.getWardName(),
                        "points", u.getPoints()
                ))
                .toList();
    }
}
