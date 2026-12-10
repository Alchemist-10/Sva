-- RLS backstop to can() on the care-sharing tables (SPEC 6.3). The app role sva_app has no
-- BYPASSRLS; every request sets app.user_id with set_config(..., true), and system jobs set
-- app.system = 'true'. Unset settings match nothing, so a forgotten set_config fails closed.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'sva_app') THEN
    CREATE ROLE sva_app NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
  END IF;
EXCEPTION WHEN duplicate_object OR unique_violation THEN
  NULL;
END
$$;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO sva_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO sva_app;
--> statement-breakpoint
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO sva_app;
--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO sva_app;
--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO sva_app;
--> statement-breakpoint
ALTER TABLE "care_links" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "care_links" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "shared_summaries" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "shared_summaries" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "emergency_cards" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "emergency_cards" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "care_links_system" ON "care_links" FOR ALL
  USING (current_setting('app.system', true) = 'true')
  WITH CHECK (current_setting('app.system', true) = 'true');
--> statement-breakpoint
CREATE POLICY "care_links_party" ON "care_links" FOR ALL
  USING (
    "grantee_user_id" = NULLIF(current_setting('app.user_id', true), '')
    OR EXISTS (
      SELECT 1 FROM "subjects" s WHERE s."id" = "care_links"."subject_id"
        AND NULLIF(current_setting('app.user_id', true), '') IN (s."owner_user_id", s."claimed_by_user_id")
    )
  )
  WITH CHECK (
    "grantee_user_id" = NULLIF(current_setting('app.user_id', true), '')
    OR EXISTS (
      SELECT 1 FROM "subjects" s WHERE s."id" = "care_links"."subject_id"
        AND NULLIF(current_setting('app.user_id', true), '') IN (s."owner_user_id", s."claimed_by_user_id")
    )
  );
--> statement-breakpoint
CREATE POLICY "shared_summaries_system" ON "shared_summaries" FOR ALL
  USING (current_setting('app.system', true) = 'true')
  WITH CHECK (current_setting('app.system', true) = 'true');
--> statement-breakpoint
CREATE POLICY "shared_summaries_owner" ON "shared_summaries" FOR ALL
  USING (EXISTS (
    SELECT 1 FROM "subjects" s WHERE s."id" = "shared_summaries"."subject_id"
      AND NULLIF(current_setting('app.user_id', true), '') = s."owner_user_id"
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM "subjects" s WHERE s."id" = "shared_summaries"."subject_id"
      AND NULLIF(current_setting('app.user_id', true), '') = s."owner_user_id"
  ));
--> statement-breakpoint
CREATE POLICY "shared_summaries_reader" ON "shared_summaries" FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM "subjects" s WHERE s."id" = "shared_summaries"."subject_id"
        AND NULLIF(current_setting('app.user_id', true), '') = s."claimed_by_user_id"
    )
    OR EXISTS (
      SELECT 1 FROM "care_links" l WHERE l."subject_id" = "shared_summaries"."subject_id"
        AND l."grantee_user_id" = NULLIF(current_setting('app.user_id', true), '')
        AND l."status" = 'active'
        AND l."scopes" && ARRAY['view_summary', 'view_adherence']::text[]
    )
  );
--> statement-breakpoint
CREATE POLICY "emergency_cards_system" ON "emergency_cards" FOR ALL
  USING (current_setting('app.system', true) = 'true')
  WITH CHECK (current_setting('app.system', true) = 'true');
--> statement-breakpoint
CREATE POLICY "emergency_cards_editor" ON "emergency_cards" FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM "subjects" s WHERE s."id" = "emergency_cards"."subject_id"
        AND NULLIF(current_setting('app.user_id', true), '') IN (s."owner_user_id", s."claimed_by_user_id")
    )
    OR EXISTS (
      SELECT 1 FROM "care_links" l WHERE l."subject_id" = "emergency_cards"."subject_id"
        AND l."grantee_user_id" = NULLIF(current_setting('app.user_id', true), '')
        AND l."status" = 'active'
        AND l."scopes" @> ARRAY['edit_emergency_card']::text[]
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM "subjects" s WHERE s."id" = "emergency_cards"."subject_id"
        AND NULLIF(current_setting('app.user_id', true), '') IN (s."owner_user_id", s."claimed_by_user_id")
    )
    OR EXISTS (
      SELECT 1 FROM "care_links" l WHERE l."subject_id" = "emergency_cards"."subject_id"
        AND l."grantee_user_id" = NULLIF(current_setting('app.user_id', true), '')
        AND l."status" = 'active'
        AND l."scopes" @> ARRAY['edit_emergency_card']::text[]
    )
  );
--> statement-breakpoint
CREATE POLICY "emergency_cards_reader" ON "emergency_cards" FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM "care_links" l WHERE l."subject_id" = "emergency_cards"."subject_id"
      AND l."grantee_user_id" = NULLIF(current_setting('app.user_id', true), '')
      AND l."status" = 'active'
  ));
