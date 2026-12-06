package com.ecoward.model;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

@Entity
@Table(name = "ewaste_bins")
public class EwasteBin {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String name;
    private String wardName;
    private String address;
    private double lat;
    private double lng;
    private int fill;
    private String status = "active";
    private String wasteTypes = "Mixed e-waste";
    private Instant lastUpdated = Instant.now();
    private String updatedBy = "Admin";

    public EwasteBin() {}

    public EwasteBin(String name, String wardName, String address, double lat, double lng, int fill, String status, String wasteTypes, String updatedBy) {
        this.name = name;
        this.wardName = wardName;
        this.address = address;
        this.lat = lat;
        this.lng = lng;
        this.fill = fill;
        this.status = status;
        this.wasteTypes = wasteTypes;
        this.updatedBy = updatedBy;
    }

    public Long getId() { return id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getWardName() { return wardName; }
    public void setWardName(String wardName) { this.wardName = wardName; }
    public String getAddress() { return address; }
    public void setAddress(String address) { this.address = address; }
    public double getLat() { return lat; }
    public void setLat(double lat) { this.lat = lat; }
    public double getLng() { return lng; }
    public void setLng(double lng) { this.lng = lng; }
    public int getFill() { return fill; }
    public void setFill(int fill) { this.fill = fill; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getWasteTypes() { return wasteTypes; }
    public void setWasteTypes(String wasteTypes) { this.wasteTypes = wasteTypes; }
    public Instant getLastUpdated() { return lastUpdated; }
    public void setLastUpdated(Instant lastUpdated) { this.lastUpdated = lastUpdated; }
    public String getUpdatedBy() { return updatedBy; }
    public void setUpdatedBy(String updatedBy) { this.updatedBy = updatedBy; }
}
