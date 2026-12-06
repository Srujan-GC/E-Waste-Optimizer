package com.ecoward.repository;

import com.ecoward.model.UserAccount;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface UserAccountRepository extends JpaRepository<UserAccount, Long> {
    Optional<UserAccount> findByEmailIgnoreCase(String email);
    long countByRole(String role);
    List<UserAccount> findTop10ByRoleOrderByPointsDesc(String role);
}
