package com.trackon.smallhorse.racedata.entity;

import org.hibernate.annotations.Immutable;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

/** racing.entry_status(출전마 결과 상태) 읽기 전용 매핑. */
@Entity
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Immutable
@Table(name = "entry_status", schema = "racing")
public class EntryStatus {

    @Id
    @Column(name = "status_code", columnDefinition = "text")
    private String statusCode;

    @Column(name = "name_ko", columnDefinition = "text")
    private String nameKo;
}
