package com.trackon.smallhorse.race.domain;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Map;
import org.springframework.data.domain.Page;

public final class RacingProfileResponse {
    private RacingProfileResponse() {}

    public record Summary(String type, String id, String name, String nameEn, Short meetCode,
                          String sex, LocalDate birthDate, Boolean active, Integer rating,
                          Integer startsTotal, Integer winsTotal, Integer secondsTotal, Integer thirdsTotal,
                          Integer startsLastYear, Integer winsLastYear, BigDecimal winRateTotal,
                          BigDecimal winRateLastYear, Long prizeTotal, LocalDate statsAt) {}
    public record SearchResult(Page<Summary> results) {}
    public record Detail(Summary profile, Map<String, Object> attributes) {}
}
