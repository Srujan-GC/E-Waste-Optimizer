package com.ecoward.controller;

import com.ecoward.model.CollectionCentre;
import com.ecoward.model.EwasteBin;
import com.ecoward.model.Ward;
import com.ecoward.repository.CollectionCentreRepository;
import com.ecoward.repository.EwasteBinRepository;
import com.ecoward.repository.PickupRequestRepository;
import com.ecoward.repository.WardRepository;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
public class WardController {
    private final WardRepository wardRepository;
    private final EwasteBinRepository binRepository;
    private final CollectionCentreRepository centreRepository;
    private final PickupRequestRepository pickupRepository;

    public WardController(
            WardRepository wardRepository,
            EwasteBinRepository binRepository,
            CollectionCentreRepository centreRepository,
            PickupRequestRepository pickupRepository) {
        this.wardRepository = wardRepository;
        this.binRepository = binRepository;
        this.centreRepository = centreRepository;
        this.pickupRepository = pickupRepository;
    }

    @GetMapping("/wards")
    public List<Ward> listWards() {
        List<Ward> wards = wardRepository.findAll();
        List<EwasteBin> bins = binRepository.findAll();
        List<CollectionCentre> centres = centreRepository.findAll();

        for (Ward w : wards) {
            String wardName = w.getName() == null ? "" : w.getName().trim().toLowerCase();
            List<EwasteBin> wardBins = bins.stream()
                    .filter(b -> b.getWardName() != null && b.getWardName().trim().toLowerCase().equals(wardName))
                    .toList();
            long wardCentres = centres.stream()
                    .filter(c -> c.getAddress() != null && c.getAddress().toLowerCase().contains(wardName))
                    .count();
            int avgFill = wardBins.isEmpty()
                    ? 0
                    : (int) Math.round(wardBins.stream().mapToInt(EwasteBin::getFill).average().orElse(0));

            w.setBins(wardBins.size());
            w.setCentres((int) wardCentres);
            w.setFill(avgFill);
        }
        return wards;
    }

    @GetMapping("/stats")
    public Map<String, Long> getStats() {
        long completedPickups = pickupRepository.findAll().stream()
                .filter(p -> "completed".equalsIgnoreCase(p.getStatus()))
                .count();
        return Map.of(
                "wards", wardRepository.count(),
                "bins", binRepository.count(),
                "centres", centreRepository.count(),
                "completedPickups", completedPickups
        );
    }
}
