package com.ecoward.controller;

import com.ecoward.model.EwasteBin;
import com.ecoward.repository.EwasteBinRepository;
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
@RequestMapping("/api/bins")
public class BinController {
    private final EwasteBinRepository binRepository;

    public BinController(EwasteBinRepository binRepository) {
        this.binRepository = binRepository;
    }

    @GetMapping
    public List<EwasteBin> listBins() {
        return binRepository.findAll();
    }

    @PostMapping
    public EwasteBin createBin(@RequestBody EwasteBin bin) {
        bin.setLastUpdated(Instant.now());
        if (bin.getUpdatedBy() == null || bin.getUpdatedBy().isBlank()) {
            bin.setUpdatedBy("Admin");
        }
        return binRepository.save(bin);
    }

    @PatchMapping("/{id}")
    public ResponseEntity<EwasteBin> updateBin(@PathVariable Long id, @RequestBody Map<String, Object> patch) {
        EwasteBin bin = binRepository.findById(id).orElse(null);
        if (bin == null) {
            return ResponseEntity.notFound().build();
        }
        if (patch.containsKey("name")) bin.setName(String.valueOf(patch.get("name")));
        if (patch.containsKey("wardName")) bin.setWardName(String.valueOf(patch.get("wardName")));
        if (patch.containsKey("address")) bin.setAddress(String.valueOf(patch.get("address")));
        if (patch.containsKey("wasteTypes")) bin.setWasteTypes(String.valueOf(patch.get("wasteTypes")));
        if (patch.containsKey("fill")) bin.setFill(((Number) patch.get("fill")).intValue());
        if (patch.containsKey("status")) bin.setStatus(String.valueOf(patch.get("status")));
        if (patch.containsKey("updatedBy")) bin.setUpdatedBy(String.valueOf(patch.get("updatedBy")));
        bin.setLastUpdated(Instant.now());
        return ResponseEntity.ok(binRepository.save(bin));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteBin(@PathVariable Long id) {
        if (!binRepository.existsById(id)) {
            return ResponseEntity.notFound().build();
        }
        binRepository.deleteById(id);
        return ResponseEntity.noContent().build();
    }
}
