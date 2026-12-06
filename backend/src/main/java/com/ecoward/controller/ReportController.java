package com.ecoward.controller;

import com.ecoward.model.BinReport;
import com.ecoward.repository.BinReportRepository;
import com.ecoward.repository.EwasteBinRepository;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/reports")
public class ReportController {
    private final BinReportRepository reportRepository;
    private final EwasteBinRepository binRepository;
    private final Path uploadDir;

    public ReportController(
            BinReportRepository reportRepository,
            EwasteBinRepository binRepository,
            @Value("${app.upload.dir}") String uploadDir) {
        this.reportRepository = reportRepository;
        this.binRepository = binRepository;
        this.uploadDir = Paths.get(uploadDir).toAbsolutePath().normalize();
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<Map<String, Object>> submitReport(
            @RequestParam(value = "binId", required = false) Long binId,
            @RequestParam("wardName") String wardName,
            @RequestParam("binLocation") String binLocation,
            @RequestParam("reportedFill") int reportedFill,
            @RequestParam(value = "wasteType", required = false) String wasteType,
            @RequestParam(value = "notes", required = false) String notes,
            @RequestParam(value = "reporterEmail", required = false) String reporterEmail,
            @RequestParam(value = "photo", required = false) MultipartFile photo) throws IOException {

        if (wardName.isBlank() || binLocation.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("message", "Ward name and bin location are required."));
        }
        if (reportedFill < 0 || reportedFill > 100) {
            return ResponseEntity.badRequest().body(Map.of("message", "Reported fill must be between 0 and 100."));
        }

        BinReport report = new BinReport();
        report.setBinId(binId);
        report.setWardName(wardName.trim());
        report.setBinLocation(binLocation.trim());
        report.setReportedFill(reportedFill);
        report.setWasteType(wasteType != null ? wasteType.trim() : "Mixed e-waste");
        report.setNotes(notes != null ? notes.trim() : "");
        if (reporterEmail != null && !reporterEmail.isBlank()) {
            report.setReporterEmail(reporterEmail.trim().toLowerCase());
        }

        if (binId != null) {
            binRepository.findById(binId).ifPresent(bin -> {
                bin.setFill(reportedFill);
                bin.setStatus(reportedFill >= 80 ? "needs_pickup" : "active");
                bin.setLastUpdated(Instant.now());
                bin.setUpdatedBy("Resident report");
                binRepository.save(bin);
            });
        }

        if (photo != null && !photo.isEmpty()) {
            String contentType = photo.getContentType();
            if (contentType == null || !contentType.startsWith("image/")) {
                return ResponseEntity.badRequest().body(Map.of("message", "Only image uploads are allowed."));
            }
            Files.createDirectories(uploadDir);
            String original = photo.getOriginalFilename() != null ? photo.getOriginalFilename() : "report.jpg";
            String sanitized = original.replaceAll("[^a-zA-Z0-9.-]", "_");
            String filename = UUID.randomUUID() + "-" + sanitized;
            Path target = uploadDir.resolve(filename).normalize();
            if (!target.startsWith(uploadDir)) {
                return ResponseEntity.badRequest().body(Map.of("message", "Invalid file path."));
            }
            photo.transferTo(target);
            report.setPhotoFilename(filename);
        }

        BinReport saved = reportRepository.save(report);
        return ResponseEntity.ok(Map.of(
                "id", saved.getId(),
                "message", "Report submitted. Thank you for helping the community."
        ));
    }
}
