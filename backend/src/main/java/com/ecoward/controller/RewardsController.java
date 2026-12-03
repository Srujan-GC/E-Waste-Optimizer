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
        List<UserAccount> top = userRepository.findTop10ByOrderByPointsDesc();
        if (!top.isEmpty()) {
            return top.stream()
                    .map(u -> Map.<String, Object>of(
                            "resident", u.getFullName(),
                            "ward", u.getWardName(),
                            "points", u.getPoints()
                    ))
                    .toList();
        }
        return List.of(
                Map.of("resident", "Aarav K.", "ward", "Jayanagar", "points", 1280),
                Map.of("resident", "Meera S.", "ward", "Indiranagar", "points", 1120),
                Map.of("resident", "Rohan P.", "ward", "Koramangala", "points", 940),
                Map.of("resident", "Ananya R.", "ward", "Whitefield", "points", 820),
                Map.of("resident", "You", "ward", "Your ward", "points", 150)
        );
    }
}
