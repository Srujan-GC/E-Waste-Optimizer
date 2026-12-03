package com.ecoward.controller;

import com.ecoward.model.CollectionCentre;
import com.ecoward.repository.CollectionCentreRepository;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/centres")
public class CentreController {
    private final CollectionCentreRepository centreRepository;

    public CentreController(CollectionCentreRepository centreRepository) {
        this.centreRepository = centreRepository;
    }

    @GetMapping
    public List<CollectionCentre> listCentres() {
        return centreRepository.findAll();
    }
}
