package com.ecoward.model;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "wards")
public class Ward {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String name;
    private String corporation;
    private String area;
    private int bins;
    private int fill;
    private int centres;

    public Ward() {}

    public Ward(String name, String corporation, String area, int bins, int fill, int centres) {
        this.name = name;
        this.corporation = corporation;
        this.area = area;
        this.bins = bins;
        this.fill = fill;
        this.centres = centres;
    }

    public Long getId() { return id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getCorporation() { return corporation; }
    public void setCorporation(String corporation) { this.corporation = corporation; }
    public String getArea() { return area; }
    public void setArea(String area) { this.area = area; }
    public int getBins() { return bins; }
    public void setBins(int bins) { this.bins = bins; }
    public int getFill() { return fill; }
    public void setFill(int fill) { this.fill = fill; }
    public int getCentres() { return centres; }
    public void setCentres(int centres) { this.centres = centres; }
}
