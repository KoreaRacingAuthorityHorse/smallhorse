package com.trackon.smallhorse.racedata.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import org.hibernate.annotations.Immutable;

/** racing.entry_status(출전마 결과 상태) 읽기 전용 매핑. */
@Entity
@Immutable
@Table(name = "entry_status", schema = "racing")
public class EntryStatus {

    @Id
    @Column(name = "status_code", columnDefinition = "text")
    private String statusCode;

    @Column(name = "name_ko", columnDefinition = "text")
    private String nameKo;

    protected EntryStatus() {
    }

    public String getStatusCode() {
        return statusCode;
    }

    public String getNameKo() {
        return nameKo;
    }
}
