package com.trackon.smallhorse.race.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "bet_pool", schema = "racing")
public class BetPool {
    @Id @Column(name = "pool_code") private String poolCode;
    @Column(name = "name_ko") private String nameKo;
    protected BetPool() {}
    public String getPoolCode() { return poolCode; }
    public String getNameKo() { return nameKo; }
}
