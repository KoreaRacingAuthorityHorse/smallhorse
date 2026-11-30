package com.trackon.smallhorse.race.service;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.trackon.smallhorse.race.domain.*;
import com.trackon.smallhorse.race.repository.*;

@Service
public class RacingProfileService {
    private final HorseRepository horses;
    private final JockeyRepository jockeys;
    private final TrainerRepository trainers;
    private final OwnerRepository owners;

    public RacingProfileService(HorseRepository horses, JockeyRepository jockeys,
                                TrainerRepository trainers, OwnerRepository owners) {
        this.horses = horses;
        this.jockeys = jockeys;
        this.trainers = trainers;
        this.owners = owners;
    }

    @Transactional(readOnly = true)
    public Page<RacingProfileResponse.Summary> search(String type, String query, Short meet,
                                                       String sort, String direction, int page, int size) {
        String normalizedType = normalizeType(type);
        String sortField = sortField(normalizedType, sort);
        Sort.Direction sortDirection = Sort.Direction.fromString(direction);
        Sort.Order order = new Sort.Order(sortDirection, sortField).nullsLast();
        PageRequest pageable = PageRequest.of(page, size, Sort.by(order).and(Sort.by("name").ascending()));
        // Keep the parameter non-null so PostgreSQL/Hibernate infer it as text in LIKE predicates.
        String normalizedQuery = query == null || query.isBlank() ? "" : query.trim();
        return switch (normalizedType) {
            case "horse" -> horses.search(normalizedQuery, meet, pageable).map(this::summary);
            case "jockey" -> jockeys.search(normalizedQuery, meet, pageable).map(this::summary);
            case "trainer" -> trainers.search(normalizedQuery, meet, pageable).map(this::summary);
            case "owner" -> owners.search(normalizedQuery, meet, pageable).map(this::summary);
            default -> throw new IllegalStateException("Unsupported profile type");
        };
    }

    @Transactional(readOnly = true)
    public RacingProfileResponse.Detail get(String type, String id) {
        String normalizedType = normalizeType(type);
        return switch (normalizedType) {
            case "horse" -> horses.findById(id).map(horse -> new RacingProfileResponse.Detail(summary(horse), horseDetails(horse)))
                .orElseThrow(() -> new ProfileNotFoundException(normalizedType, id));
            case "jockey" -> jockeys.findById(id).map(person -> new RacingProfileResponse.Detail(summary(person), jockeyDetails(person)))
                .orElseThrow(() -> new ProfileNotFoundException(normalizedType, id));
            case "trainer" -> trainers.findById(id).map(person -> new RacingProfileResponse.Detail(summary(person), trainerDetails(person)))
                .orElseThrow(() -> new ProfileNotFoundException(normalizedType, id));
            case "owner" -> owners.findById(id).map(person -> new RacingProfileResponse.Detail(summary(person), ownerDetails(person)))
                .orElseThrow(() -> new ProfileNotFoundException(normalizedType, id));
            default -> throw new IllegalStateException("Unsupported profile type");
        };
    }

    private String normalizeType(String type) {
        String value = type.toLowerCase();
        if (!List.of("horse", "jockey", "trainer", "owner").contains(value)) {
            throw new IllegalArgumentException("type must be horse, jockey, trainer, or owner");
        }
        return value;
    }

    private String sortField(String type, String sort) {
        String value = sort == null ? "winRate" : sort;
        if (List.of("name", "winRate", "starts", "wins").contains(value)) {
            return switch (value) {
                case "name" -> "name";
                case "winRate" -> "winRateTotal";
                case "starts" -> "startsTotal";
                default -> "winsTotal";
            };
        }
        if ((type.equals("horse") || type.equals("owner")) && value.equals("prize")) return "prizeTotal";
        if (type.equals("horse") && value.equals("rating")) return "rating";
        throw new IllegalArgumentException("sort is not supported for " + type);
    }

    private RacingProfileResponse.Summary summary(Horse h) {
        return new RacingProfileResponse.Summary("horse", h.getId(), h.getName(), h.getNameEn(), h.getHomeMeet(),
            h.getSex(), h.getBirthDate(), h.getActive(), h.getRating(), h.getStartsTotal(), h.getWinsTotal(),
            h.getSecondsTotal(), h.getThirdsTotal(), h.getStartsLastYear(), h.getWinsLastYear(),
            h.getWinRateTotal(), null, h.getPrizeTotal(), h.getStatsAt());
    }
    private RacingProfileResponse.Summary summary(Jockey j) {
        return new RacingProfileResponse.Summary("jockey", j.getId(), j.getName(), j.getNameEn(), j.getHomeMeet(),
            null, j.getBirthDate(), j.getRetiredDate() == null, null, j.getStartsTotal(), j.getWinsTotal(),
            j.getSecondsTotal(), j.getThirdsTotal(), j.getStartsLastYear(), j.getWinsLastYear(),
            j.getWinRateTotal(), j.getWinRateLastYear(), null, j.getStatsAt());
    }
    private RacingProfileResponse.Summary summary(Trainer t) {
        return new RacingProfileResponse.Summary("trainer", t.getId(), t.getName(), t.getNameEn(), t.getHomeMeet(),
            null, t.getBirthDate(), null, null, t.getStartsTotal(), t.getWinsTotal(), t.getSecondsTotal(),
            t.getThirdsTotal(), t.getStartsLastYear(), t.getWinsLastYear(), t.getWinRateTotal(),
            t.getWinRateLastYear(), null, t.getStatsAt());
    }
    private RacingProfileResponse.Summary summary(Owner o) {
        return new RacingProfileResponse.Summary("owner", o.getId(), o.getName(), o.getNameEn(), o.getHomeMeet(),
            null, null, null, null, o.getStartsTotal(), o.getWinsTotal(), null, null,
            o.getStartsLastYear(), o.getWinsLastYear(), o.getWinRateTotal(), null,
            o.getPrizeTotal(), o.getStatsAt());
    }

    private Map<String, Object> horseDetails(Horse h) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("birthCountry", h.getBirthCountry()); m.put("grade", h.getGrade());
        m.put("sireId", h.getSireId()); m.put("sireName", h.getSireName());
        m.put("damId", h.getDamId()); m.put("damName", h.getDamName());
        m.put("trainerId", h.getTrainerId()); m.put("ownerId", h.getOwnerId());
        m.put("purchasePrice", h.getPurchasePrice()); m.put("purchaseNote", h.getPurchaseNote());
        m.put("secondsLastYear", h.getSecondsLastYear()); m.put("thirdsLastYear", h.getThirdsLastYear());
        return m;
    }
    private Map<String, Object> jockeyDetails(Jockey j) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("part", j.getPart()); m.put("debutDate", j.getDebutDate()); m.put("retiredDate", j.getRetiredDate());
        m.put("minimumCarriedKg", j.getCarryKgMin()); m.put("secondsLastYear", j.getSecondsLastYear());
        m.put("thirdsLastYear", j.getThirdsLastYear()); m.put("quinellaRateTotal", j.getQnlRateTotal());
        m.put("quinellaRateLastYear", j.getQnlRateLastYear());
        return m;
    }
    private Map<String, Object> trainerDetails(Trainer t) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("part", t.getPart()); m.put("debutDate", t.getDebutDate());
        m.put("secondsLastYear", t.getSecondsLastYear()); m.put("thirdsLastYear", t.getThirdsLastYear());
        m.put("quinellaRateTotal", t.getQnlRateTotal()); m.put("quinellaRateLastYear", t.getQnlRateLastYear());
        m.put("placeRateTotal", t.getPlaceRateTotal()); m.put("placeRateLastYear", t.getPlaceRateLastYear());
        return m;
    }
    private Map<String, Object> ownerDetails(Owner o) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("horsesOwned", o.getHorsesOwned()); m.put("horsesTotal", o.getHorsesTotal());
        m.put("firstRegistrationDate", o.getFirstRegDate()); m.put("startsLastYear", o.getStartsLastYear());
        m.put("winsLastYear", o.getWinsLastYear()); m.put("prizeLastYear", o.getPrizeLastYear());
        return m;
    }
}
