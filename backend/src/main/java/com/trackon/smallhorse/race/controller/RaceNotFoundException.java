package com.trackon.smallhorse.race.controller;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.ResponseStatus;

@ResponseStatus(HttpStatus.NOT_FOUND)
public class RaceNotFoundException extends RuntimeException {
    public RaceNotFoundException(String raceKey) {
        super("Race not found: " + raceKey);
    }
}
