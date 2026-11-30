package com.trackon.smallhorse.race.repository;

import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import com.trackon.smallhorse.race.domain.EntryCareerSnapshot;
import com.trackon.smallhorse.race.domain.EntryCareerSnapshotId;

public interface EntryCareerSnapshotRepository extends JpaRepository<EntryCareerSnapshot, EntryCareerSnapshotId> {
    List<EntryCareerSnapshot> findAllByRaceIdAndChulNoIn(Long raceId, Collection<Short> chulNos);
}
