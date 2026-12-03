package com.ecoward.config;

import com.ecoward.model.CollectionCentre;
import com.ecoward.model.Ward;
import com.ecoward.repository.CollectionCentreRepository;
import com.ecoward.repository.WardRepository;
import java.util.List;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;

@Component
public class DataSeeder implements CommandLineRunner {
    private final WardRepository wardRepository;
    private final CollectionCentreRepository centreRepository;

    public DataSeeder(WardRepository wardRepository, CollectionCentreRepository centreRepository) {
        this.wardRepository = wardRepository;
        this.centreRepository = centreRepository;
    }

    @Override
    public void run(String... args) {
        if (wardRepository.count() == 0) {
            wardRepository.saveAll(List.of(
                    new Ward("Shivajinagar", "Bengaluru Central", "Central Bengaluru", 12, 62, 3),
                    new Ward("Vasanth Nagar", "Bengaluru Central", "Central Bengaluru", 9, 38, 2),
                    new Ward("Jayanagar", "Bengaluru South", "South Bengaluru", 15, 74, 4),
                    new Ward("Basavanagudi", "Bengaluru South", "South Bengaluru", 11, 51, 2),
                    new Ward("Koramangala", "Bengaluru South", "South Bengaluru", 14, 83, 3),
                    new Ward("BTM Layout", "Bengaluru South", "South Bengaluru", 10, 29, 2),
                    new Ward("Indiranagar", "Bengaluru East", "East Bengaluru", 13, 67, 3),
                    new Ward("Marathahalli", "Bengaluru East", "East Bengaluru", 8, 91, 2),
                    new Ward("Whitefield", "Bengaluru East", "East Bengaluru", 16, 45, 4),
                    new Ward("Malleshwaram", "Bengaluru West", "West Bengaluru", 12, 57, 3),
                    new Ward("Rajajinagar", "Bengaluru West", "West Bengaluru", 10, 33, 2),
                    new Ward("Yelahanka", "Bengaluru North", "North Bengaluru", 9, 71, 2)
            ));
        }

        if (centreRepository.count() == 0) {
            centreRepository.saveAll(List.of(
                    new CollectionCentre("KSPCB-authorized recycler – example listing", "Peenya Industrial Area, Bengaluru", 13.0285, 77.5197, "Authorized recycler", false),
                    new CollectionCentre("E-waste collection point – demo", "Indiranagar, Bengaluru", 12.9784, 77.6408, "Collection point", false),
                    new CollectionCentre("E-waste collection point – demo", "Jayanagar, Bengaluru", 12.9250, 77.5838, "Collection point", false),
                    new CollectionCentre("E-waste collection point – demo", "Whitefield, Bengaluru", 12.9698, 77.7500, "Collection point", false),
                    new CollectionCentre("E-waste collection point – demo", "Koramangala, Bengaluru", 12.9352, 77.6245, "Collection point", false)
            ));
        }
    }
}
