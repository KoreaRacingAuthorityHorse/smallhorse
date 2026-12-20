-- TRACK:ON ERD (ERDCloud 가져오기용, PostgreSQL 문법) · 경주 데이터 + 서비스(유저·포인트·구매)
-- DB 이미지(db/init/01_schema.sql)와 같은 테이블·컬럼·관계. 스키마 이름, 생성 컬럼, CHECK 제약처럼
-- ERD 도구가 못 읽을 수 있는 부분만 뺐다.
-- ERDCloud: 새 ERD → 가져오기(Import) → DBMS PostgreSQL → 이 파일 내용 붙여넣기
-- COMMENT가 ERDCloud의 논리 이름(한글)으로 표시된다.

CREATE TABLE racecourse (
  meet_code SMALLINT NOT NULL,
  name VARCHAR(20) NOT NULL,
  region VARCHAR(20) NOT NULL,
  lap_m INT NULL,
  PRIMARY KEY (meet_code)
);
COMMENT ON TABLE racecourse IS '경마장';

CREATE TABLE bet_pool (
  pool_code VARCHAR(20) NOT NULL,
  name_ko VARCHAR(20) NOT NULL,
  picks SMALLINT NOT NULL,
  ordered BOOLEAN NOT NULL,
  sort_order SMALLINT NOT NULL,
  PRIMARY KEY (pool_code)
);
COMMENT ON TABLE bet_pool IS '승식';

CREATE TABLE entry_status (
  status_code VARCHAR(20) NOT NULL,
  name_ko VARCHAR(20) NOT NULL,
  refundable BOOLEAN NOT NULL,
  description VARCHAR(200) NULL,
  PRIMARY KEY (status_code)
);
COMMENT ON TABLE entry_status IS '출전상태';

CREATE TABLE glossary (
  term_id SERIAL NOT NULL,
  category VARCHAR(50) NOT NULL,
  term VARCHAR(50) NOT NULL,
  easy_desc VARCHAR(500) NOT NULL,
  api_fields VARCHAR(200) NULL,
  example VARCHAR(500) NULL,
  confidence VARCHAR(10) NOT NULL,
  PRIMARY KEY (term_id)
);
COMMENT ON TABLE glossary IS '용어사전';

CREATE TABLE jockey (
  jk_no VARCHAR(10) NOT NULL,
  name VARCHAR(50) NOT NULL,
  name_en VARCHAR(100) NULL,
  home_meet SMALLINT NULL,
  part VARCHAR(20) NULL,
  birth_date DATE NULL,
  debut_date DATE NULL,
  retired_date DATE NULL,
  carry_kg_min NUMERIC(4,1) NULL,
  starts_total INT NULL,
  wins_total INT NULL,
  seconds_total INT NULL,
  thirds_total INT NULL,
  starts_1y INT NULL,
  wins_1y INT NULL,
  seconds_1y INT NULL,
  thirds_1y INT NULL,
  win_rate_total NUMERIC(5,1) NULL,
  qnl_rate_total NUMERIC(5,1) NULL,
  win_rate_1y NUMERIC(5,1) NULL,
  qnl_rate_1y NUMERIC(5,1) NULL,
  stats_at DATE NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (jk_no)
);
COMMENT ON TABLE jockey IS '기수';

CREATE TABLE trainer (
  tr_no VARCHAR(10) NOT NULL,
  name VARCHAR(50) NOT NULL,
  name_en VARCHAR(100) NULL,
  home_meet SMALLINT NULL,
  part VARCHAR(20) NULL,
  birth_date DATE NULL,
  debut_date DATE NULL,
  starts_total INT NULL,
  wins_total INT NULL,
  seconds_total INT NULL,
  thirds_total INT NULL,
  starts_1y INT NULL,
  wins_1y INT NULL,
  seconds_1y INT NULL,
  thirds_1y INT NULL,
  win_rate_total NUMERIC(5,1) NULL,
  qnl_rate_total NUMERIC(5,1) NULL,
  plc_rate_total NUMERIC(5,1) NULL,
  win_rate_1y NUMERIC(5,1) NULL,
  qnl_rate_1y NUMERIC(5,1) NULL,
  plc_rate_1y NUMERIC(5,1) NULL,
  stats_at DATE NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (tr_no)
);
COMMENT ON TABLE trainer IS '조교사';

CREATE TABLE owner (
  ow_no VARCHAR(10) NOT NULL,
  name VARCHAR(100) NOT NULL,
  name_en VARCHAR(200) NULL,
  home_meet SMALLINT NULL,
  horses_owned INT NULL,
  horses_total INT NULL,
  first_reg_date DATE NULL,
  starts_total INT NULL,
  wins_total INT NULL,
  starts_1y INT NULL,
  wins_1y INT NULL,
  prize_total BIGINT NULL,
  prize_1y BIGINT NULL,
  stats_at DATE NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (ow_no)
);
COMMENT ON TABLE owner IS '마주';

CREATE TABLE horse (
  hr_no VARCHAR(10) NOT NULL,
  name VARCHAR(50) NOT NULL,
  name_en VARCHAR(100) NULL,
  sex VARCHAR(5) NULL,
  birth_date DATE NULL,
  birth_country VARCHAR(20) NULL,
  home_meet SMALLINT NULL,
  sire_hr_no VARCHAR(10) NULL,
  sire_name VARCHAR(100) NULL,
  dam_hr_no VARCHAR(10) NULL,
  dam_name VARCHAR(100) NULL,
  grade VARCHAR(20) NULL,
  rating INT NULL,
  trainer_no VARCHAR(10) NULL,
  owner_no VARCHAR(10) NULL,
  purchase_price BIGINT NULL,
  purchase_note VARCHAR(100) NULL,
  is_active BOOLEAN NULL,
  starts_total INT NULL,
  wins_total INT NULL,
  seconds_total INT NULL,
  thirds_total INT NULL,
  starts_1y INT NULL,
  wins_1y INT NULL,
  seconds_1y INT NULL,
  thirds_1y INT NULL,
  prize_total BIGINT NULL,
  stats_at DATE NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (hr_no)
);
COMMENT ON TABLE horse IS '경주마';

CREATE TABLE horse_rating_history (
  hr_no VARCHAR(10) NOT NULL,
  captured_at DATE NOT NULL,
  seq SMALLINT NOT NULL,
  rating INT NOT NULL,
  PRIMARY KEY (hr_no, captured_at, seq)
);
COMMENT ON TABLE horse_rating_history IS '레이팅이력';

CREATE TABLE horse_treatment (
  treatment_id BIGSERIAL NOT NULL,
  hr_no VARCHAR(10) NOT NULL,
  treated_on DATE NOT NULL,
  ill_name VARCHAR(200) NOT NULL,
  hospital VARCHAR(100) NULL,
  place VARCHAR(100) NULL,
  captured_at DATE NOT NULL DEFAULT current_date,
  PRIMARY KEY (treatment_id)
);
COMMENT ON TABLE horse_treatment IS '진료이력';

CREATE TABLE race (
  race_id BIGSERIAL NOT NULL,
  meet_code SMALLINT NOT NULL,
  race_date DATE NOT NULL,
  race_no SMALLINT NOT NULL,
  race_key VARCHAR(20) NOT NULL,
  race_day_seq INT NULL,
  status VARCHAR(20) NOT NULL,
  is_final BOOLEAN NOT NULL,
  race_name VARCHAR(100) NULL,
  distance_m INT NOT NULL,
  grade_raw VARCHAR(20) NULL,
  grade SMALLINT NULL,
  origin_cond VARCHAR(10) NULL,
  weight_rule VARCHAR(20) NULL,
  age_cond VARCHAR(20) NULL,
  sex_cond VARCHAR(20) NULL,
  rating_min INT NULL,
  rating_max INT NULL,
  prize_1st BIGINT NULL,
  prize_2nd BIGINT NULL,
  prize_3rd BIGINT NULL,
  prize_4th BIGINT NULL,
  prize_5th BIGINT NULL,
  bonus_1st BIGINT NULL,
  bonus_2nd BIGINT NULL,
  bonus_3rd BIGINT NULL,
  scheduled_start TIMESTAMPTZ NULL,
  actual_start TIMESTAMPTZ NULL,
  start_change_reason VARCHAR(200) NULL,
  weather VARCHAR(20) NULL,
  track_state VARCHAR(20) NULL,
  water_pct NUMERIC(4,1) NULL,
  wind_speed NUMERIC(4,1) NULL,
  temperature NUMERIC(4,1) NULL,
  tempo SMALLINT NULL,
  leader_3f_time NUMERIC(5,1) NULL,
  leader_4f_time NUMERIC(5,1) NULL,
  sales_total BIGINT NULL,
  n_entries SMALLINT NULL,
  n_starters SMALLINT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (race_id),
  CONSTRAINT uq_race_key UNIQUE (race_key),
  CONSTRAINT uq_race UNIQUE (meet_code, race_date, race_no)
);
COMMENT ON TABLE race IS '경주';

CREATE TABLE race_entry (
  race_id BIGINT NOT NULL,
  chul_no SMALLINT NOT NULL,
  hr_no VARCHAR(10) NOT NULL,
  horse_name VARCHAR(50) NOT NULL,
  jk_no VARCHAR(10) NULL,
  jockey_name VARCHAR(50) NULL,
  tr_no VARCHAR(10) NULL,
  trainer_name VARCHAR(50) NULL,
  ow_no VARCHAR(10) NULL,
  owner_name VARCHAR(100) NULL,
  sex VARCHAR(5) NULL,
  age SMALLINT NULL,
  birth_country VARCHAR(20) NULL,
  rating INT NULL,
  carried_kg NUMERIC(4,1) NULL,
  carried_note VARCHAR(20) NULL,
  jockey_allowance_kg NUMERIC(3,1) NULL,
  body_weight_kg SMALLINT NULL,
  body_weight_delta SMALLINT NULL,
  equipment VARCHAR(200) NULL,
  bleeding_count SMALLINT NULL,
  last_bleeding_date DATE NULL,
  medical_note VARCHAR(500) NULL,
  status_code VARCHAR(20) NOT NULL,
  finish_pos SMALLINT NULL,
  finish_time NUMERIC(6,1) NULL,
  margin_raw VARCHAR(20) NULL,
  margin_len NUMERIC(5,2) NULL,
  margin_to_winner NUMERIC(6,2) NULL,
  win_odds NUMERIC(7,1) NULL,
  place_odds NUMERIC(7,1) NULL,
  popularity_rank SMALLINT NULL,
  s1f_rank SMALLINT NULL,
  g3f_rank SMALLINT NULL,
  g1f_rank SMALLINT NULL,
  s1f_time NUMERIC(5,1) NULL,
  last3f_time NUMERIC(5,1) NULL,
  last1f_time NUMERIC(5,1) NULL,
  PRIMARY KEY (race_id, chul_no),
  CONSTRAINT uq_entry_horse UNIQUE (race_id, hr_no)
);
COMMENT ON TABLE race_entry IS '출전마';

CREATE TABLE entry_checkpoint (
  race_id BIGINT NOT NULL,
  chul_no SMALLINT NOT NULL,
  checkpoint VARCHAR(10) NOT NULL,
  seq SMALLINT NOT NULL,
  meters_from_start INT NULL,
  pass_rank SMALLINT NULL,
  cum_time NUMERIC(6,1) NULL,
  PRIMARY KEY (race_id, chul_no, checkpoint)
);
COMMENT ON TABLE entry_checkpoint IS '지점별기록';

CREATE TABLE race_split (
  race_id BIGINT NOT NULL,
  furlong SMALLINT NOT NULL,
  meters INT NOT NULL,
  split_time NUMERIC(5,1) NULL,
  cum_time NUMERIC(6,1) NULL,
  PRIMARY KEY (race_id, furlong)
);
COMMENT ON TABLE race_split IS '구간기록';

CREATE TABLE race_corner_order (
  race_id BIGINT NOT NULL,
  checkpoint VARCHAR(10) NOT NULL,
  order_raw VARCHAR(200) NOT NULL,
  PRIMARY KEY (race_id, checkpoint)
);
COMMENT ON TABLE race_corner_order IS '통과순서';

CREATE TABLE race_payout (
  race_id BIGINT NOT NULL,
  pool_code VARCHAR(20) NOT NULL,
  hit_no SMALLINT NOT NULL,
  combination VARCHAR(20) NOT NULL,
  odds NUMERIC(9,1) NOT NULL,
  PRIMARY KEY (race_id, pool_code, hit_no)
);
COMMENT ON TABLE race_payout IS '적중배당';

CREATE TABLE race_odds (
  race_id BIGINT NOT NULL,
  pool_code VARCHAR(20) NOT NULL,
  combination VARCHAR(20) NOT NULL,
  odds NUMERIC(9,1) NOT NULL,
  PRIMARY KEY (race_id, pool_code, combination)
);
COMMENT ON TABLE race_odds IS '전체조합배당';

CREATE TABLE entry_change (
  change_id BIGSERIAL NOT NULL,
  race_id BIGINT NOT NULL,
  chul_no SMALLINT NOT NULL,
  change_type VARCHAR(10) NOT NULL,
  before_jk_no VARCHAR(10) NULL,
  after_jk_no VARCHAR(10) NULL,
  before_kg NUMERIC(4,1) NULL,
  after_kg NUMERIC(4,1) NULL,
  reason VARCHAR(200) NULL,
  announced_at TIMESTAMPTZ NULL,
  PRIMARY KEY (change_id)
);
COMMENT ON TABLE entry_change IS '출전변경';

CREATE TABLE entry_career_snapshot (
  race_id BIGINT NOT NULL,
  chul_no SMALLINT NOT NULL,
  hr_starts_total INT NULL,
  hr_wins_total INT NULL,
  hr_seconds_total INT NULL,
  hr_starts_1y INT NULL,
  hr_wins_1y INT NULL,
  hr_seconds_1y INT NULL,
  jk_starts_total INT NULL,
  jk_wins_total INT NULL,
  jk_starts_1y INT NULL,
  jk_wins_1y INT NULL,
  tr_starts_total INT NULL,
  tr_wins_total INT NULL,
  tr_starts_1y INT NULL,
  tr_wins_1y INT NULL,
  PRIMARY KEY (race_id, chul_no)
);
COMMENT ON TABLE entry_career_snapshot IS '경주시점성적';

CREATE TABLE ingest_log (
  ingest_id BIGSERIAL NOT NULL,
  source_api VARCHAR(100) NOT NULL,
  params JSONB NOT NULL,
  rows_loaded INT NOT NULL,
  loaded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  note VARCHAR(200) NULL,
  PRIMARY KEY (ingest_id)
);
COMMENT ON TABLE ingest_log IS '적재이력';

-- 관계
ALTER TABLE jockey  ADD CONSTRAINT fk_jockey_meet  FOREIGN KEY (home_meet) REFERENCES racecourse (meet_code);
ALTER TABLE trainer ADD CONSTRAINT fk_trainer_meet FOREIGN KEY (home_meet) REFERENCES racecourse (meet_code);
ALTER TABLE owner   ADD CONSTRAINT fk_owner_meet   FOREIGN KEY (home_meet) REFERENCES racecourse (meet_code);
ALTER TABLE horse   ADD CONSTRAINT fk_horse_meet    FOREIGN KEY (home_meet)  REFERENCES racecourse (meet_code);
ALTER TABLE horse   ADD CONSTRAINT fk_horse_trainer FOREIGN KEY (trainer_no) REFERENCES trainer (tr_no);
ALTER TABLE horse   ADD CONSTRAINT fk_horse_owner   FOREIGN KEY (owner_no)   REFERENCES owner (ow_no);
ALTER TABLE horse_rating_history ADD CONSTRAINT fk_rating_horse    FOREIGN KEY (hr_no) REFERENCES horse (hr_no);
ALTER TABLE horse_treatment      ADD CONSTRAINT fk_treatment_horse FOREIGN KEY (hr_no) REFERENCES horse (hr_no);
ALTER TABLE race ADD CONSTRAINT fk_race_meet FOREIGN KEY (meet_code) REFERENCES racecourse (meet_code);
ALTER TABLE race_entry ADD CONSTRAINT fk_entry_race    FOREIGN KEY (race_id)     REFERENCES race (race_id);
ALTER TABLE race_entry ADD CONSTRAINT fk_entry_horse   FOREIGN KEY (hr_no)       REFERENCES horse (hr_no);
ALTER TABLE race_entry ADD CONSTRAINT fk_entry_jockey  FOREIGN KEY (jk_no)       REFERENCES jockey (jk_no);
ALTER TABLE race_entry ADD CONSTRAINT fk_entry_trainer FOREIGN KEY (tr_no)       REFERENCES trainer (tr_no);
ALTER TABLE race_entry ADD CONSTRAINT fk_entry_owner   FOREIGN KEY (ow_no)       REFERENCES owner (ow_no);
ALTER TABLE race_entry ADD CONSTRAINT fk_entry_status  FOREIGN KEY (status_code) REFERENCES entry_status (status_code);
ALTER TABLE entry_checkpoint      ADD CONSTRAINT fk_checkpoint_entry FOREIGN KEY (race_id, chul_no) REFERENCES race_entry (race_id, chul_no);
ALTER TABLE entry_change          ADD CONSTRAINT fk_change_entry     FOREIGN KEY (race_id, chul_no) REFERENCES race_entry (race_id, chul_no);
ALTER TABLE entry_career_snapshot ADD CONSTRAINT fk_snapshot_entry   FOREIGN KEY (race_id, chul_no) REFERENCES race_entry (race_id, chul_no);
ALTER TABLE race_split        ADD CONSTRAINT fk_split_race  FOREIGN KEY (race_id) REFERENCES race (race_id);
ALTER TABLE race_corner_order ADD CONSTRAINT fk_corner_race FOREIGN KEY (race_id) REFERENCES race (race_id);
ALTER TABLE race_payout ADD CONSTRAINT fk_payout_race FOREIGN KEY (race_id)   REFERENCES race (race_id);
ALTER TABLE race_payout ADD CONSTRAINT fk_payout_pool FOREIGN KEY (pool_code) REFERENCES bet_pool (pool_code);
ALTER TABLE race_odds   ADD CONSTRAINT fk_odds_race   FOREIGN KEY (race_id)   REFERENCES race (race_id);
ALTER TABLE race_odds   ADD CONSTRAINT fk_odds_pool   FOREIGN KEY (pool_code) REFERENCES bet_pool (pool_code);

-- 컬럼 논리 이름
COMMENT ON COLUMN racecourse.meet_code IS '경마장코드';
COMMENT ON COLUMN racecourse.name IS '경마장명';
COMMENT ON COLUMN racecourse.region IS '권역';
COMMENT ON COLUMN racecourse.lap_m IS '한바퀴길이(m)';
COMMENT ON COLUMN bet_pool.pool_code IS '승식코드';
COMMENT ON COLUMN bet_pool.name_ko IS '승식명';
COMMENT ON COLUMN bet_pool.picks IS '선택마수';
COMMENT ON COLUMN bet_pool.ordered IS '순서있음';
COMMENT ON COLUMN bet_pool.sort_order IS '정렬순서';
COMMENT ON COLUMN entry_status.status_code IS '상태코드';
COMMENT ON COLUMN entry_status.name_ko IS '상태명';
COMMENT ON COLUMN entry_status.refundable IS '환불여부';
COMMENT ON COLUMN entry_status.description IS '설명';
COMMENT ON COLUMN glossary.term_id IS '용어ID';
COMMENT ON COLUMN glossary.category IS '분류';
COMMENT ON COLUMN glossary.term IS '용어';
COMMENT ON COLUMN glossary.easy_desc IS '쉬운설명';
COMMENT ON COLUMN glossary.api_fields IS '관련API필드';
COMMENT ON COLUMN glossary.example IS '예시';
COMMENT ON COLUMN glossary.confidence IS '확실성';
COMMENT ON COLUMN jockey.jk_no IS '기수번호';
COMMENT ON COLUMN jockey.name IS '기수명';
COMMENT ON COLUMN jockey.name_en IS '영문명';
COMMENT ON COLUMN jockey.home_meet IS '소속경마장';
COMMENT ON COLUMN jockey.part IS '소속조';
COMMENT ON COLUMN jockey.birth_date IS '생년월일';
COMMENT ON COLUMN jockey.debut_date IS '데뷔일';
COMMENT ON COLUMN jockey.retired_date IS '은퇴일';
COMMENT ON COLUMN jockey.carry_kg_min IS '최저기승중량';
COMMENT ON COLUMN jockey.starts_total IS '통산출전';
COMMENT ON COLUMN jockey.wins_total IS '통산1위';
COMMENT ON COLUMN jockey.seconds_total IS '통산2위';
COMMENT ON COLUMN jockey.thirds_total IS '통산3위';
COMMENT ON COLUMN jockey.starts_1y IS '1년출전';
COMMENT ON COLUMN jockey.wins_1y IS '1년1위';
COMMENT ON COLUMN jockey.seconds_1y IS '1년2위';
COMMENT ON COLUMN jockey.thirds_1y IS '1년3위';
COMMENT ON COLUMN jockey.win_rate_total IS '통산승률';
COMMENT ON COLUMN jockey.qnl_rate_total IS '통산복승률';
COMMENT ON COLUMN jockey.win_rate_1y IS '1년승률';
COMMENT ON COLUMN jockey.qnl_rate_1y IS '1년복승률';
COMMENT ON COLUMN jockey.stats_at IS '성적수집일';
COMMENT ON COLUMN jockey.updated_at IS '수정일시';
COMMENT ON COLUMN trainer.tr_no IS '조교사번호';
COMMENT ON COLUMN trainer.name IS '조교사명';
COMMENT ON COLUMN trainer.name_en IS '영문명';
COMMENT ON COLUMN trainer.home_meet IS '소속경마장';
COMMENT ON COLUMN trainer.part IS '소속조';
COMMENT ON COLUMN trainer.birth_date IS '생년월일';
COMMENT ON COLUMN trainer.debut_date IS '데뷔일';
COMMENT ON COLUMN trainer.starts_total IS '통산출전';
COMMENT ON COLUMN trainer.wins_total IS '통산1위';
COMMENT ON COLUMN trainer.seconds_total IS '통산2위';
COMMENT ON COLUMN trainer.thirds_total IS '통산3위';
COMMENT ON COLUMN trainer.starts_1y IS '1년출전';
COMMENT ON COLUMN trainer.wins_1y IS '1년1위';
COMMENT ON COLUMN trainer.seconds_1y IS '1년2위';
COMMENT ON COLUMN trainer.thirds_1y IS '1년3위';
COMMENT ON COLUMN trainer.win_rate_total IS '통산승률';
COMMENT ON COLUMN trainer.qnl_rate_total IS '통산복승률';
COMMENT ON COLUMN trainer.plc_rate_total IS '통산3위내율';
COMMENT ON COLUMN trainer.win_rate_1y IS '1년승률';
COMMENT ON COLUMN trainer.qnl_rate_1y IS '1년복승률';
COMMENT ON COLUMN trainer.plc_rate_1y IS '1년3위내율';
COMMENT ON COLUMN trainer.stats_at IS '성적수집일';
COMMENT ON COLUMN trainer.updated_at IS '수정일시';
COMMENT ON COLUMN owner.ow_no IS '마주번호';
COMMENT ON COLUMN owner.name IS '마주명';
COMMENT ON COLUMN owner.name_en IS '영문명';
COMMENT ON COLUMN owner.home_meet IS '소속경마장';
COMMENT ON COLUMN owner.horses_owned IS '현재보유두수';
COMMENT ON COLUMN owner.horses_total IS '누적보유두수';
COMMENT ON COLUMN owner.first_reg_date IS '최초등록일';
COMMENT ON COLUMN owner.starts_total IS '통산출전';
COMMENT ON COLUMN owner.wins_total IS '통산1위';
COMMENT ON COLUMN owner.starts_1y IS '1년출전';
COMMENT ON COLUMN owner.wins_1y IS '1년1위';
COMMENT ON COLUMN owner.prize_total IS '통산상금';
COMMENT ON COLUMN owner.prize_1y IS '1년상금';
COMMENT ON COLUMN owner.stats_at IS '성적수집일';
COMMENT ON COLUMN owner.updated_at IS '수정일시';
COMMENT ON COLUMN horse.hr_no IS '마번';
COMMENT ON COLUMN horse.name IS '마명';
COMMENT ON COLUMN horse.name_en IS '영문마명';
COMMENT ON COLUMN horse.sex IS '성별';
COMMENT ON COLUMN horse.birth_date IS '생년월일';
COMMENT ON COLUMN horse.birth_country IS '산지';
COMMENT ON COLUMN horse.home_meet IS '소속경마장';
COMMENT ON COLUMN horse.sire_hr_no IS '부마번';
COMMENT ON COLUMN horse.sire_name IS '부마명';
COMMENT ON COLUMN horse.dam_hr_no IS '모마번';
COMMENT ON COLUMN horse.dam_name IS '모마명';
COMMENT ON COLUMN horse.grade IS '등급';
COMMENT ON COLUMN horse.rating IS '레이팅';
COMMENT ON COLUMN horse.trainer_no IS '조교사번호';
COMMENT ON COLUMN horse.owner_no IS '마주번호';
COMMENT ON COLUMN horse.purchase_price IS '도입가';
COMMENT ON COLUMN horse.purchase_note IS '도입가원문';
COMMENT ON COLUMN horse.is_active IS '현역여부';
COMMENT ON COLUMN horse.starts_total IS '통산출전';
COMMENT ON COLUMN horse.wins_total IS '통산1위';
COMMENT ON COLUMN horse.seconds_total IS '통산2위';
COMMENT ON COLUMN horse.thirds_total IS '통산3위';
COMMENT ON COLUMN horse.starts_1y IS '1년출전';
COMMENT ON COLUMN horse.wins_1y IS '1년1위';
COMMENT ON COLUMN horse.seconds_1y IS '1년2위';
COMMENT ON COLUMN horse.thirds_1y IS '1년3위';
COMMENT ON COLUMN horse.prize_total IS '통산상금';
COMMENT ON COLUMN horse.stats_at IS '성적수집일';
COMMENT ON COLUMN horse.updated_at IS '수정일시';
COMMENT ON COLUMN horse_rating_history.hr_no IS '마번';
COMMENT ON COLUMN horse_rating_history.captured_at IS '수집일';
COMMENT ON COLUMN horse_rating_history.seq IS '순번(1=최근)';
COMMENT ON COLUMN horse_rating_history.rating IS '레이팅';
COMMENT ON COLUMN horse_treatment.treatment_id IS '진료ID';
COMMENT ON COLUMN horse_treatment.hr_no IS '마번';
COMMENT ON COLUMN horse_treatment.treated_on IS '진료일';
COMMENT ON COLUMN horse_treatment.ill_name IS '병명';
COMMENT ON COLUMN horse_treatment.hospital IS '동물병원';
COMMENT ON COLUMN horse_treatment.place IS '진료장소';
COMMENT ON COLUMN horse_treatment.captured_at IS '수집일';
COMMENT ON COLUMN race.race_id IS '경주ID';
COMMENT ON COLUMN race.meet_code IS '경마장코드';
COMMENT ON COLUMN race.race_date IS '경주일';
COMMENT ON COLUMN race.race_no IS '경주번호';
COMMENT ON COLUMN race.race_key IS '경주키(경마장-일자-번호)';
COMMENT ON COLUMN race.race_day_seq IS '경마일순번';
COMMENT ON COLUMN race.status IS '상태(예정/완료/취소)';
COMMENT ON COLUMN race.is_final IS '결과확정';
COMMENT ON COLUMN race.race_name IS '경주명';
COMMENT ON COLUMN race.distance_m IS '거리(m)';
COMMENT ON COLUMN race.grade_raw IS '등급원문';
COMMENT ON COLUMN race.grade IS '등급';
COMMENT ON COLUMN race.origin_cond IS '산지조건';
COMMENT ON COLUMN race.weight_rule IS '부담중량방식';
COMMENT ON COLUMN race.age_cond IS '연령조건';
COMMENT ON COLUMN race.sex_cond IS '성별조건';
COMMENT ON COLUMN race.rating_min IS '레이팅하한';
COMMENT ON COLUMN race.rating_max IS '레이팅상한';
COMMENT ON COLUMN race.prize_1st IS '1착상금';
COMMENT ON COLUMN race.prize_2nd IS '2착상금';
COMMENT ON COLUMN race.prize_3rd IS '3착상금';
COMMENT ON COLUMN race.prize_4th IS '4착상금';
COMMENT ON COLUMN race.prize_5th IS '5착상금';
COMMENT ON COLUMN race.bonus_1st IS '1착부가상금';
COMMENT ON COLUMN race.bonus_2nd IS '2착부가상금';
COMMENT ON COLUMN race.bonus_3rd IS '3착부가상금';
COMMENT ON COLUMN race.scheduled_start IS '예정발주시각';
COMMENT ON COLUMN race.actual_start IS '실제발주시각';
COMMENT ON COLUMN race.start_change_reason IS '발주변경사유';
COMMENT ON COLUMN race.weather IS '날씨';
COMMENT ON COLUMN race.track_state IS '주로상태';
COMMENT ON COLUMN race.water_pct IS '함수율(%)';
COMMENT ON COLUMN race.wind_speed IS '풍속';
COMMENT ON COLUMN race.temperature IS '기온';
COMMENT ON COLUMN race.tempo IS '주로빠르기';
COMMENT ON COLUMN race.leader_3f_time IS '선두3F기록';
COMMENT ON COLUMN race.leader_4f_time IS '선두4F기록';
COMMENT ON COLUMN race.sales_total IS '총매출';
COMMENT ON COLUMN race.n_entries IS '출전등록두수';
COMMENT ON COLUMN race.n_starters IS '출주두수';
COMMENT ON COLUMN race.updated_at IS '수정일시';
COMMENT ON COLUMN race_entry.race_id IS '경주ID';
COMMENT ON COLUMN race_entry.chul_no IS '출주번호';
COMMENT ON COLUMN race_entry.hr_no IS '마번';
COMMENT ON COLUMN race_entry.horse_name IS '당시마명';
COMMENT ON COLUMN race_entry.jk_no IS '기수번호';
COMMENT ON COLUMN race_entry.jockey_name IS '당시기수명';
COMMENT ON COLUMN race_entry.tr_no IS '조교사번호';
COMMENT ON COLUMN race_entry.trainer_name IS '당시조교사명';
COMMENT ON COLUMN race_entry.ow_no IS '마주번호';
COMMENT ON COLUMN race_entry.owner_name IS '당시마주명';
COMMENT ON COLUMN race_entry.sex IS '성별';
COMMENT ON COLUMN race_entry.age IS '연령';
COMMENT ON COLUMN race_entry.birth_country IS '산지';
COMMENT ON COLUMN race_entry.rating IS '레이팅';
COMMENT ON COLUMN race_entry.carried_kg IS '부담중량';
COMMENT ON COLUMN race_entry.carried_note IS '증량표시';
COMMENT ON COLUMN race_entry.jockey_allowance_kg IS '수습감량';
COMMENT ON COLUMN race_entry.body_weight_kg IS '마체중';
COMMENT ON COLUMN race_entry.body_weight_delta IS '마체중증감';
COMMENT ON COLUMN race_entry.equipment IS '장구';
COMMENT ON COLUMN race_entry.bleeding_count IS '폐출혈횟수';
COMMENT ON COLUMN race_entry.last_bleeding_date IS '최근폐출혈일';
COMMENT ON COLUMN race_entry.medical_note IS '최근진료메모';
COMMENT ON COLUMN race_entry.status_code IS '출전상태';
COMMENT ON COLUMN race_entry.finish_pos IS '착순';
COMMENT ON COLUMN race_entry.finish_time IS '경주기록(초)';
COMMENT ON COLUMN race_entry.margin_raw IS '착차원문';
COMMENT ON COLUMN race_entry.margin_len IS '착차(마신)';
COMMENT ON COLUMN race_entry.margin_to_winner IS '1위와착차';
COMMENT ON COLUMN race_entry.win_odds IS '단승배당';
COMMENT ON COLUMN race_entry.place_odds IS '연승배당';
COMMENT ON COLUMN race_entry.popularity_rank IS '인기순위';
COMMENT ON COLUMN race_entry.s1f_rank IS 'S1F순위';
COMMENT ON COLUMN race_entry.g3f_rank IS 'G3F순위';
COMMENT ON COLUMN race_entry.g1f_rank IS 'G1F순위';
COMMENT ON COLUMN race_entry.s1f_time IS '초반200m기록';
COMMENT ON COLUMN race_entry.last3f_time IS '마지막600m기록';
COMMENT ON COLUMN race_entry.last1f_time IS '마지막200m기록';
COMMENT ON COLUMN entry_checkpoint.race_id IS '경주ID';
COMMENT ON COLUMN entry_checkpoint.chul_no IS '출주번호';
COMMENT ON COLUMN entry_checkpoint.checkpoint IS '지점';
COMMENT ON COLUMN entry_checkpoint.seq IS '지점순서';
COMMENT ON COLUMN entry_checkpoint.meters_from_start IS '출발후거리(m)';
COMMENT ON COLUMN entry_checkpoint.pass_rank IS '통과순위';
COMMENT ON COLUMN entry_checkpoint.cum_time IS '누적기록(초)';
COMMENT ON COLUMN race_split.race_id IS '경주ID';
COMMENT ON COLUMN race_split.furlong IS '구간번호';
COMMENT ON COLUMN race_split.meters IS '거리(m)';
COMMENT ON COLUMN race_split.split_time IS '구간기록';
COMMENT ON COLUMN race_split.cum_time IS '누적기록';
COMMENT ON COLUMN race_corner_order.race_id IS '경주ID';
COMMENT ON COLUMN race_corner_order.checkpoint IS '지점';
COMMENT ON COLUMN race_corner_order.order_raw IS '통과순서원문';
COMMENT ON COLUMN race_payout.race_id IS '경주ID';
COMMENT ON COLUMN race_payout.pool_code IS '승식코드';
COMMENT ON COLUMN race_payout.hit_no IS '적중순번';
COMMENT ON COLUMN race_payout.combination IS '적중조합';
COMMENT ON COLUMN race_payout.odds IS '확정배당';
COMMENT ON COLUMN race_odds.race_id IS '경주ID';
COMMENT ON COLUMN race_odds.pool_code IS '승식코드';
COMMENT ON COLUMN race_odds.combination IS '조합';
COMMENT ON COLUMN race_odds.odds IS '확정배당';
COMMENT ON COLUMN entry_change.change_id IS '변경ID';
COMMENT ON COLUMN entry_change.race_id IS '경주ID';
COMMENT ON COLUMN entry_change.chul_no IS '출주번호';
COMMENT ON COLUMN entry_change.change_type IS '변경유형(기수변경/출전취소)';
COMMENT ON COLUMN entry_change.before_jk_no IS '변경전기수';
COMMENT ON COLUMN entry_change.after_jk_no IS '변경후기수';
COMMENT ON COLUMN entry_change.before_kg IS '변경전중량';
COMMENT ON COLUMN entry_change.after_kg IS '변경후중량';
COMMENT ON COLUMN entry_change.reason IS '사유';
COMMENT ON COLUMN entry_change.announced_at IS '발표일시';
COMMENT ON COLUMN entry_career_snapshot.race_id IS '경주ID';
COMMENT ON COLUMN entry_career_snapshot.chul_no IS '출주번호';
COMMENT ON COLUMN entry_career_snapshot.hr_starts_total IS '말통산출전';
COMMENT ON COLUMN entry_career_snapshot.hr_wins_total IS '말통산1위';
COMMENT ON COLUMN entry_career_snapshot.hr_seconds_total IS '말통산2위';
COMMENT ON COLUMN entry_career_snapshot.hr_starts_1y IS '말1년출전';
COMMENT ON COLUMN entry_career_snapshot.hr_wins_1y IS '말1년1위';
COMMENT ON COLUMN entry_career_snapshot.hr_seconds_1y IS '말1년2위';
COMMENT ON COLUMN entry_career_snapshot.jk_starts_total IS '기수통산출전';
COMMENT ON COLUMN entry_career_snapshot.jk_wins_total IS '기수통산1위';
COMMENT ON COLUMN entry_career_snapshot.jk_starts_1y IS '기수1년출전';
COMMENT ON COLUMN entry_career_snapshot.jk_wins_1y IS '기수1년1위';
COMMENT ON COLUMN entry_career_snapshot.tr_starts_total IS '조교사통산출전';
COMMENT ON COLUMN entry_career_snapshot.tr_wins_total IS '조교사통산1위';
COMMENT ON COLUMN entry_career_snapshot.tr_starts_1y IS '조교사1년출전';
COMMENT ON COLUMN entry_career_snapshot.tr_wins_1y IS '조교사1년1위';
COMMENT ON COLUMN ingest_log.ingest_id IS '적재ID';
COMMENT ON COLUMN ingest_log.source_api IS '원천API';
COMMENT ON COLUMN ingest_log.params IS '요청조건';
COMMENT ON COLUMN ingest_log.rows_loaded IS '적재건수';
COMMENT ON COLUMN ingest_log.loaded_at IS '적재일시';
COMMENT ON COLUMN ingest_log.note IS '메모';

-- ─────────────────────────────────────────────────────────────
-- 서비스 도메인: 유저·포인트·구매 (backend Flyway V1~V3 와 같은 구조)
-- race_kind 는 실제 DB에서 PostgreSQL enum(racing.race_kind)이지만 ERD 도구 호환을 위해 VARCHAR 로 적었다.
-- ─────────────────────────────────────────────────────────────

CREATE TABLE users (
  id BIGSERIAL NOT NULL,
  provider VARCHAR(20) NOT NULL,
  provider_id VARCHAR(100) NOT NULL,
  password_hash VARCHAR(100) NULL,
  email VARCHAR(255) NOT NULL,
  name VARCHAR(100) NULL,
  nickname VARCHAR(30) NULL,
  profile_image_url VARCHAR(500) NULL,
  role VARCHAR(20) NOT NULL,
  status VARCHAR(20) NOT NULL,
  point_balance BIGINT NOT NULL DEFAULT 0,
  terms_agreed_at TIMESTAMPTZ NULL,
  last_login_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (id),
  CONSTRAINT uk_users_provider_provider_id UNIQUE (provider, provider_id),
  CONSTRAINT uk_users_nickname UNIQUE (nickname)
);
COMMENT ON TABLE users IS '유저';

CREATE TABLE bet_purchase (
  purchase_id UUID NOT NULL,
  user_id BIGINT NOT NULL,
  race_id BIGINT NOT NULL,
  race_kind VARCHAR(20) NOT NULL,
  total_stake BIGINT NOT NULL,
  status VARCHAR(20) NOT NULL,
  request_hash VARCHAR(64) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (purchase_id),
  CONSTRAINT uq_bet_purchase_id_race UNIQUE (purchase_id, race_id)
);
COMMENT ON TABLE bet_purchase IS '구매';

CREATE TABLE bet_purchase_slot (
  slot_id BIGSERIAL NOT NULL,
  purchase_id UUID NOT NULL,
  slot_order INT NOT NULL,
  mode VARCHAR(20) NOT NULL,
  PRIMARY KEY (slot_id),
  CONSTRAINT uq_bet_purchase_slot_order UNIQUE (purchase_id, slot_order)
);
COMMENT ON TABLE bet_purchase_slot IS '구매묶음';

CREATE TABLE bet_ticket (
  ticket_id BIGSERIAL NOT NULL,
  slot_id BIGINT NOT NULL,
  purchase_id UUID NOT NULL,
  race_id BIGINT NOT NULL,
  ticket_order INT NOT NULL,
  bet_type VARCHAR(20) NOT NULL,
  unit_stake BIGINT NOT NULL,
  outcome VARCHAR(10) NULL,
  return_amount BIGINT NULL,
  settled_odds NUMERIC(9,1) NULL,
  settled_at TIMESTAMPTZ NULL,
  PRIMARY KEY (ticket_id),
  CONSTRAINT uq_bet_ticket_slot_order UNIQUE (slot_id, ticket_order)
);
COMMENT ON TABLE bet_ticket IS '마권';

CREATE TABLE bet_ticket_selection (
  ticket_id BIGINT NOT NULL,
  race_id BIGINT NOT NULL,
  chul_no SMALLINT NOT NULL,
  hr_no VARCHAR(10) NOT NULL,
  jk_no VARCHAR(10) NULL,
  position SMALLINT NULL,
  PRIMARY KEY (ticket_id, chul_no)
);
COMMENT ON TABLE bet_ticket_selection IS '마권선택말';

CREATE TABLE point_ledger (
  ledger_id BIGSERIAL NOT NULL,
  user_id BIGINT NOT NULL,
  purchase_id UUID NULL,
  delta BIGINT NOT NULL,
  balance_after BIGINT NOT NULL,
  transaction_type VARCHAR(30) NOT NULL,
  reference_type VARCHAR(30) NOT NULL,
  reference_id VARCHAR(100) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (ledger_id)
);
COMMENT ON TABLE point_ledger IS '포인트내역';

-- 서비스 도메인 관계
ALTER TABLE bet_purchase ADD CONSTRAINT fk_purchase_user FOREIGN KEY (user_id) REFERENCES users (id);
ALTER TABLE bet_purchase ADD CONSTRAINT fk_purchase_race FOREIGN KEY (race_id) REFERENCES race (race_id);
ALTER TABLE bet_purchase_slot ADD CONSTRAINT fk_slot_purchase FOREIGN KEY (purchase_id) REFERENCES bet_purchase (purchase_id);
ALTER TABLE bet_ticket ADD CONSTRAINT fk_ticket_slot FOREIGN KEY (slot_id) REFERENCES bet_purchase_slot (slot_id);
ALTER TABLE bet_ticket ADD CONSTRAINT fk_ticket_purchase_race FOREIGN KEY (purchase_id, race_id) REFERENCES bet_purchase (purchase_id, race_id);
ALTER TABLE bet_ticket ADD CONSTRAINT fk_ticket_pool FOREIGN KEY (bet_type) REFERENCES bet_pool (pool_code);
ALTER TABLE bet_ticket_selection ADD CONSTRAINT fk_selection_ticket FOREIGN KEY (ticket_id) REFERENCES bet_ticket (ticket_id);
ALTER TABLE bet_ticket_selection ADD CONSTRAINT fk_selection_entry FOREIGN KEY (race_id, chul_no) REFERENCES race_entry (race_id, chul_no);
ALTER TABLE point_ledger ADD CONSTRAINT fk_ledger_user FOREIGN KEY (user_id) REFERENCES users (id);
ALTER TABLE point_ledger ADD CONSTRAINT fk_ledger_purchase FOREIGN KEY (purchase_id) REFERENCES bet_purchase (purchase_id);

-- 서비스 도메인 컬럼 논리 이름
COMMENT ON COLUMN users.id IS '유저ID';
COMMENT ON COLUMN users.provider IS '로그인제공자';
COMMENT ON COLUMN users.provider_id IS '제공자쪽ID';
COMMENT ON COLUMN users.password_hash IS '비밀번호해시(자체가입)';
COMMENT ON COLUMN users.email IS '이메일';
COMMENT ON COLUMN users.name IS '이름';
COMMENT ON COLUMN users.nickname IS '닉네임';
COMMENT ON COLUMN users.profile_image_url IS '프로필이미지';
COMMENT ON COLUMN users.role IS '권한';
COMMENT ON COLUMN users.status IS '상태';
COMMENT ON COLUMN users.point_balance IS '현재포인트';
COMMENT ON COLUMN users.terms_agreed_at IS '약관동의일시';
COMMENT ON COLUMN users.last_login_at IS '최근로그인';
COMMENT ON COLUMN users.created_at IS '가입일시';
COMMENT ON COLUMN users.updated_at IS '수정일시';
COMMENT ON COLUMN bet_purchase.purchase_id IS '구매ID';
COMMENT ON COLUMN bet_purchase.user_id IS '유저ID';
COMMENT ON COLUMN bet_purchase.race_id IS '경주ID';
COMMENT ON COLUMN bet_purchase.race_kind IS '경주종류(예정/지난경주)';
COMMENT ON COLUMN bet_purchase.total_stake IS '총구매금액';
COMMENT ON COLUMN bet_purchase.status IS '구매상태(대기/정산/취소)';
COMMENT ON COLUMN bet_purchase.request_hash IS '요청해시(재시도판별)';
COMMENT ON COLUMN bet_purchase.created_at IS '구매일시';
COMMENT ON COLUMN bet_purchase_slot.slot_id IS '묶음ID';
COMMENT ON COLUMN bet_purchase_slot.purchase_id IS '구매ID';
COMMENT ON COLUMN bet_purchase_slot.slot_order IS '묶음순서';
COMMENT ON COLUMN bet_purchase_slot.mode IS '구매방식(개별/조합)';
COMMENT ON COLUMN bet_ticket.ticket_id IS '마권ID';
COMMENT ON COLUMN bet_ticket.slot_id IS '묶음ID';
COMMENT ON COLUMN bet_ticket.purchase_id IS '구매ID';
COMMENT ON COLUMN bet_ticket.race_id IS '경주ID';
COMMENT ON COLUMN bet_ticket.ticket_order IS '마권순서';
COMMENT ON COLUMN bet_ticket.bet_type IS '승식';
COMMENT ON COLUMN bet_ticket.unit_stake IS '금액';
COMMENT ON COLUMN bet_ticket.outcome IS '정산결과(적중/미적중/환불)';
COMMENT ON COLUMN bet_ticket.return_amount IS '돌려받은포인트';
COMMENT ON COLUMN bet_ticket.settled_odds IS '적중배당';
COMMENT ON COLUMN bet_ticket.settled_at IS '정산일시';
COMMENT ON COLUMN bet_ticket_selection.ticket_id IS '마권ID';
COMMENT ON COLUMN bet_ticket_selection.race_id IS '경주ID';
COMMENT ON COLUMN bet_ticket_selection.chul_no IS '출주번호';
COMMENT ON COLUMN bet_ticket_selection.hr_no IS '마번';
COMMENT ON COLUMN bet_ticket_selection.jk_no IS '기수번호';
COMMENT ON COLUMN bet_ticket_selection.position IS '예측착순(순서형승식)';
COMMENT ON COLUMN point_ledger.ledger_id IS '내역ID';
COMMENT ON COLUMN point_ledger.user_id IS '유저ID';
COMMENT ON COLUMN point_ledger.purchase_id IS '구매ID';
COMMENT ON COLUMN point_ledger.delta IS '변동포인트';
COMMENT ON COLUMN point_ledger.balance_after IS '변동후잔액';
COMMENT ON COLUMN point_ledger.transaction_type IS '거래종류(구매/지급)';
COMMENT ON COLUMN point_ledger.reference_type IS '참조종류';
COMMENT ON COLUMN point_ledger.reference_id IS '참조ID';
COMMENT ON COLUMN point_ledger.created_at IS '기록일시';
