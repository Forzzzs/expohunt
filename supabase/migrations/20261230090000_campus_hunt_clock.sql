-- Records without a deadline are historical. Keep their identifiers, scores and codes intact.
ALTER TABLE campex.rounds
 ADD COLUMN ends_at bigint,
 ADD COLUMN paused_at bigint,
 ADD COLUMN revision integer NOT NULL DEFAULT 0,
 ADD CONSTRAINT clock_valid CHECK (
   (ends_at IS NULL AND paused_at IS NULL) OR
   (ends_at IS NOT NULL AND ends_at > started AND session_no IS NOT NULL
    AND (paused_at IS NULL OR (paused_at >= started AND paused_at < ends_at)))
 );
GRANT SELECT (ends_at,paused_at,revision), INSERT (ends_at),
      UPDATE (ends_at,paused_at,revision) ON campex.rounds TO campex_runtime;

-- The existing lock_class_set trigger must allow a clock change after issuance
-- while retaining the lock on classes. Only timed rounds share the new roster.
CREATE OR REPLACE FUNCTION campex.check_session_config()
RETURNS trigger LANGUAGE plpgsql SET search_path TO pg_catalog,campex AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(270712);
 IF NEW.ends_at IS NULL OR NEW.session_no IS NULL OR NEW.class_mask IS NULL THEN
   RAISE EXCEPTION 'Sesi tidak aktif';
 END IF;
 IF TG_OP='UPDATE' THEN
   IF OLD.ends_at IS NULL OR OLD.id<>(SELECT max(id) FROM rounds)
      OR (NEW.id,NEW.session_no,NEW.started) IS DISTINCT FROM (OLD.id,OLD.session_no,OLD.started)
      OR NEW.revision<>OLD.revision+1
      OR (NEW.class_mask<>OLD.class_mask AND EXISTS(SELECT FROM tickets WHERE round_id=OLD.id)) THEN
     RAISE EXCEPTION 'Sesi terkunci';
   END IF;
 ELSIF NEW.id<>(SELECT coalesce(max(id),0)+1 FROM rounds)
    OR NEW.session_no<>(SELECT coalesce(max(session_no),0)+1 FROM rounds)
    OR NEW.ends_at<>NEW.started+2400000 OR NEW.paused_at IS NOT NULL
    OR EXISTS(SELECT FROM rounds WHERE ends_at IS NOT NULL AND (paused_at IS NOT NULL OR ends_at>NEW.started)) THEN
   RAISE EXCEPTION 'Urutan sesi tidak sesuai';
 END IF;
 IF EXISTS(SELECT FROM rounds WHERE ends_at IS NOT NULL AND id<>NEW.id AND (class_mask & NEW.class_mask)<>0) THEN
   RAISE EXCEPTION 'Pembagian kelas tidak valid';
 END IF;
 RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION campex.check_ticket_class()
RETURNS trigger LANGUAGE plpgsql SET search_path TO pg_catalog,campex AS $$
BEGIN
 IF NOT EXISTS (
   SELECT FROM rounds WHERE id=NEW.round_id AND ends_at IS NOT NULL AND paused_at IS NULL
     AND NEW.issued>=started AND NEW.issued<ends_at
     AND (NEW.classid IS NULL OR (
       NEW.redeemed>=NEW.issued AND NEW.redeemed<ends_at+600000
       AND (class_mask & (1 << (NEW.classid-1)))<>0
     ))
 ) THEN RAISE EXCEPTION 'Kelas atau waktu tidak sesuai dengan sesi kode' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END;
$$;
