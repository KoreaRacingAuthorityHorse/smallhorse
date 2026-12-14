-- 마권별 정산 결과. 지난 경주(PAST_BLIND)는 구매 즉시 정산하고, 예정 경주는 결과 확정 후 채운다.
-- 추가 전용 migration: 기존 행은 NULL(미정산)로 남는다.
ALTER TABLE racing.bet_ticket
    ADD COLUMN outcome text CHECK (outcome IS NULL OR outcome IN ('HIT', 'MISS', 'REFUND')),
    ADD COLUMN return_amount bigint CHECK (return_amount IS NULL OR return_amount >= 0),
    ADD COLUMN settled_odds numeric(9, 1),
    ADD COLUMN settled_at timestamptz,
    ADD CONSTRAINT ck_bet_ticket_settlement_complete
        CHECK ((outcome IS NULL AND return_amount IS NULL AND settled_at IS NULL)
            OR (outcome IS NOT NULL AND return_amount IS NOT NULL AND settled_at IS NOT NULL));
