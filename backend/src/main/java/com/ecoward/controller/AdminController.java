package com.ecoward.controller;

import com.ecoward.model.BinReport;
import com.ecoward.model.CollectionCentre;
import com.ecoward.model.PickupRequest;
import com.ecoward.model.Ward;
import com.ecoward.repository.BinReportRepository;
import com.ecoward.repository.CollectionCentreRepository;
import com.ecoward.repository.EwasteBinRepository;
import com.ecoward.repository.PickupRequestRepository;
import com.ecoward.repository.UserAccountRepository;
import com.ecoward.repository.WardRepository;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin")
public class AdminController {
    private final BinReportRepository reportRepository;
    private final PickupRequestRepository pickupRepository;
    private final EwasteBinRepository binRepository;
    private final CollectionCentreRepository centreRepository;
    private final WardRepository wardRepository;
    private final UserAccountRepository userRepository;

    public AdminController(
            BinReportRepository reportRepository,
            PickupRequestRepository pickupRepository,
            EwasteBinRepository binRepository,
            CollectionCentreRepository centreRepository,
            WardRepository wardRepository,
            UserAccountRepository userRepository) {
        this.reportRepository = reportRepository;
        this.pickupRepository = pickupRepository;
        this.binRepository = binRepository;
        this.centreRepository = centreRepository;
        this.wardRepository = wardRepository;
        this.userRepository = userRepository;
    }

    @GetMapping("/reports")
    public List<BinReport> listReports() {
        return reportRepository.findAll();
    }

    @PatchMapping("/reports/{id}")
    public ResponseEntity<BinReport> updateReport(
            @PathVariable Long id,
            @RequestBody Map<String, Object> body) {
        BinReport report = reportRepository.findById(id).orElse(null);
        if (report == null) return ResponseEntity.notFound().build();

        boolean wasVerified = "verified".equalsIgnoreCase(report.getReviewStatus());
        String nextStatus = body.containsKey("reviewStatus")
                ? String.valueOf(body.get("reviewStatus"))
                : report.getReviewStatus();
        report.setReviewStatus(nextStatus);

        if ("verified".equalsIgnoreCase(nextStatus) && !wasVerified && report.getReporterEmail() != null) {
            userRepository.findByEmailIgnoreCase(report.getReporterEmail()).ifPresent(user -> {
                user.setPoints(user.getPoints() + 50);
                userRepository.save(user);
            });
        }

        boolean applyToBin = Boolean.TRUE.equals(body.get("applyToBin"));
        if (applyToBin && report.getBinId() != null) {
            binRepository.findById(report.getBinId()).ifPresent(bin -> {
                bin.setFill(report.getReportedFill());
                bin.setStatus(report.getReportedFill() >= 80 ? "needs_pickup" : "active");
                bin.setLastUpdated(Instant.now());
                bin.setUpdatedBy("Admin (verified report)");
                binRepository.save(bin);
            });
        }
        return ResponseEntity.ok(reportRepository.save(report));
    }

    @GetMapping("/pickups")
    public List<PickupRequest> listPickups() {
        return pickupRepository.findAll();
    }

    @PatchMapping("/pickups/{id}")
    public ResponseEntity<PickupRequest> updatePickup(
            @PathVariable Long id,
            @RequestBody Map<String, String> body) {
        PickupRequest pickup = pickupRepository.findById(id).orElse(null);
        if (pickup == null) return ResponseEntity.notFound().build();

        boolean wasCompleted = "completed".equalsIgnoreCase(pickup.getStatus());
        if (body.containsKey("status")) {
            pickup.setStatus(body.get("status"));
        }

        if ("completed".equalsIgnoreCase(pickup.getStatus()) && !wasCompleted && pickup.getUserEmail() != null) {
            userRepository.findByEmailIgnoreCase(pickup.getUserEmail()).ifPresent(user -> {
                user.setPoints(user.getPoints() + 100);
                userRepository.save(user);
            });
        }

        return ResponseEntity.ok(pickupRepository.save(pickup));
    }

    @PostMapping("/wards")
    public Ward createWard(@RequestBody Ward ward) {
        ward.setBins(0);
        ward.setFill(0);
        ward.setCentres(0);
        return wardRepository.save(ward);
    }

    @DeleteMapping("/wards/{id}")
    public ResponseEntity<Void> deleteWard(@PathVariable Long id) {
        if (!wardRepository.existsById(id)) return ResponseEntity.notFound().build();
        wardRepository.deleteById(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/centres")
    public CollectionCentre createCentre(@RequestBody CollectionCentre centre) {
        return centreRepository.save(centre);
    }

    @PatchMapping("/centres/{id}/toggle-verified")
    public ResponseEntity<CollectionCentre> toggleCentreVerified(@PathVariable Long id) {
        CollectionCentre centre = centreRepository.findById(id).orElse(null);
        if (centre == null) return ResponseEntity.notFound().build();
        centre.setVerified(!centre.isVerified());
        return ResponseEntity.ok(centreRepository.save(centre));
    }

    @DeleteMapping("/centres/{id}")
    public ResponseEntity<Void> deleteCentre(@PathVariable Long id) {
        if (!centreRepository.existsById(id)) return ResponseEntity.notFound().build();
        centreRepository.deleteById(id);
        return ResponseEntity.noContent().build();
    }
}
