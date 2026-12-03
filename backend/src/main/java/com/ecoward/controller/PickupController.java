package com.ecoward.controller;

import com.ecoward.model.PickupRequest;
import com.ecoward.repository.PickupRequestRepository;
import jakarta.validation.Valid;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/pickups")
public class PickupController {
    private final PickupRequestRepository pickupRepository;

    public PickupController(PickupRequestRepository pickupRepository) {
        this.pickupRepository = pickupRepository;
    }

    @PostMapping
    public ResponseEntity<Map<String, Object>> submitPickup(@Valid @RequestBody PickupRequest request) {
        request.setStatus("pending");
        PickupRequest saved = pickupRepository.save(request);
        return ResponseEntity.ok(Map.of(
                "id", saved.getId(),
                "message", "Pickup request submitted. The collection team will contact you."
        ));
    }
}
