-- Destructive development-only reset.
-- Preserve exactly the racing tables declared by db/init/01_schema.sql.
-- Drop all other user tables before applying Flyway. No CASCADE is used; unexpected
-- dependencies make the transaction fail and roll back instead of changing protected tables.

BEGIN;

DO $reset$
DECLARE
    protected_tables constant text[] := ARRAY[
        'racecourse', 'bet_pool', 'entry_status', 'glossary', 'jockey', 'trainer', 'owner', 'horse',
        'horse_rating_history', 'horse_treatment', 'race', 'race_entry', 'entry_checkpoint', 'race_split',
        'race_corner_order', 'race_payout', 'race_odds', 'entry_change', 'entry_career_snapshot', 'ingest_log'
    ];
    missing_tables text[];
    drop_list text;
BEGIN
    IF current_database() <> 'trackon' OR current_user <> 'trackon' THEN
        RAISE EXCEPTION 'Refusing reset outside trackon database/user (current: % / %)', current_database(), current_user;
    END IF;

    SELECT array_agg(name)
    INTO missing_tables
    FROM unnest(protected_tables) AS expected(name)
    WHERE to_regclass(format('%I.%I', 'racing', name)) IS NULL;

    IF missing_tables IS NOT NULL THEN
        RAISE EXCEPTION 'Refusing reset because protected init tables are missing: %', missing_tables;
    END IF;

    SELECT string_agg(format('%I.%I', schemaname, tablename), ', ' ORDER BY schemaname, tablename)
    INTO drop_list
    FROM pg_tables
    WHERE schemaname NOT IN ('pg_catalog', 'information_schema')
      AND NOT (schemaname = 'racing' AND tablename = ANY(protected_tables));

    IF drop_list IS NOT NULL THEN
        RAISE NOTICE 'Dropping non-init tables: %', drop_list;
        EXECUTE 'DROP TABLE ' || drop_list;
    END IF;
END
$reset$;

COMMIT;
