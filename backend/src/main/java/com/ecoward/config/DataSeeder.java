package com.ecoward.config;

import org.springframework.stereotype.Component;

@Component
public class DataSeeder {
    // No prototype or demo seed data is inserted at startup.
    // Administrators register the first admin account via /api/auth/setup-admin
    // and enter real wards, bins, and collection centres from the Admin console.
}
