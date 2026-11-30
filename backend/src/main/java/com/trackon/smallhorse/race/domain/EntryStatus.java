package com.trackon.smallhorse.race.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "entry_status", schema = "racing")
public class EntryStatus {
    @Id
    @Column(name = "status_code")
    private String statusCode;

    @Column(name = "name_ko", nullable = false)
    private String nameKo;

    @Column(nullable = false)
    private boolean refundable;

    protected EntryStatus() {}

    public String getStatusCode() { return statusCode; }
    public String getNameKo() { return nameKo; }
    public boolean isRefundable() { return refundable; }
}
