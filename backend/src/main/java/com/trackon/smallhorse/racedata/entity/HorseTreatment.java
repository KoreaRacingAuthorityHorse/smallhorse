package com.trackon.smallhorse.racedata.entity;

import java.time.LocalDate;

import org.hibernate.annotations.Immutable;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

/** racing.horse_treatment(진료 이력) 읽기 전용 매핑. */
@Entity
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Immutable
@Table(name = "horse_treatment", schema = "racing")
public class HorseTreatment {

    @Id
    @Column(name = "treatment_id")
    private Long treatmentId;

    @Column(name = "hr_no", columnDefinition = "text")
    private String hrNo;

    @Column(name = "treated_on")
    private LocalDate treatedOn;

    @Column(name = "ill_name", columnDefinition = "text")
    private String illName;
}
