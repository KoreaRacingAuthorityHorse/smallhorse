package com.trackon.smallhorse.race.controller;

import org.springframework.data.domain.Page;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import com.trackon.smallhorse.race.domain.RacingProfileResponse;
import com.trackon.smallhorse.race.service.RacingProfileService;

@RestController
public class RacingProfileController {
    private final RacingProfileService profiles;

    public RacingProfileController(RacingProfileService profiles) { this.profiles = profiles; }

    @GetMapping("/api/horses")
    public RacingProfileResponse.SearchResult horses(@RequestParam(required = false) String query,
            @RequestParam(required = false) Short meet, @RequestParam(defaultValue = "winRate") String sort,
            @RequestParam(defaultValue = "desc") String direction, @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return search("horse", query, meet, sort, direction, page, size);
    }

    @GetMapping("/api/horses/{id}")
    public RacingProfileResponse.Detail horse(@PathVariable String id) { return profiles.get("horse", id); }

    @GetMapping("/api/jockeys")
    public RacingProfileResponse.SearchResult jockeys(@RequestParam(required = false) String query,
            @RequestParam(required = false) Short meet, @RequestParam(defaultValue = "winRate") String sort,
            @RequestParam(defaultValue = "desc") String direction, @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return search("jockey", query, meet, sort, direction, page, size);
    }

    @GetMapping("/api/jockeys/{id}")
    public RacingProfileResponse.Detail jockey(@PathVariable String id) { return profiles.get("jockey", id); }

    @GetMapping("/api/trainers")
    public RacingProfileResponse.SearchResult trainers(@RequestParam(required = false) String query,
            @RequestParam(required = false) Short meet, @RequestParam(defaultValue = "winRate") String sort,
            @RequestParam(defaultValue = "desc") String direction, @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return search("trainer", query, meet, sort, direction, page, size);
    }

    @GetMapping("/api/trainers/{id}")
    public RacingProfileResponse.Detail trainer(@PathVariable String id) { return profiles.get("trainer", id); }

    @GetMapping("/api/owners")
    public RacingProfileResponse.SearchResult owners(@RequestParam(required = false) String query,
            @RequestParam(required = false) Short meet, @RequestParam(defaultValue = "winRate") String sort,
            @RequestParam(defaultValue = "desc") String direction, @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return search("owner", query, meet, sort, direction, page, size);
    }

    @GetMapping("/api/owners/{id}")
    public RacingProfileResponse.Detail owner(@PathVariable String id) { return profiles.get("owner", id); }

    private RacingProfileResponse.SearchResult search(String type, String query, Short meet,
            String sort, String direction, int page, int size) {
        if (page < 0 || size < 1 || size > 100) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "page must be non-negative and size must be between 1 and 100");
        }
        if (meet != null && (meet < 1 || meet > 4)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "meet must be between 1 and 4");
        }
        if (query != null && query.length() > 100) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "query must not exceed 100 characters");
        }
        Page<RacingProfileResponse.Summary> result = profiles.search(type, query, meet, sort, direction, page, size);
        return new RacingProfileResponse.SearchResult(result);
    }
}
