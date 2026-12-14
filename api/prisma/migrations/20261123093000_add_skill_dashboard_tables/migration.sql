CREATE TYPE "lumina"."SkillDashboardStatus" AS ENUM ('ACTIVE', 'INACTIVE');
CREATE TYPE "lumina"."SkillQuarter" AS ENUM ('Q1', 'Q2', 'Q3', 'Q4');

CREATE TABLE "lumina"."capability_frameworks" (
    "id" VARCHAR(36) NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "description" TEXT,
    "version" VARCHAR(30),
    "status" "lumina"."SkillDashboardStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "capability_frameworks_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "lumina"."capability_groups" (
    "id" VARCHAR(36) NOT NULL,
    "framework_id" VARCHAR(36) NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "description" TEXT,
    "target_level" INTEGER,
    "status" "lumina"."SkillDashboardStatus" NOT NULL DEFAULT 'ACTIVE',
    "display_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "capability_groups_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "lumina"."skills" (
    "id" VARCHAR(36) NOT NULL,
    "framework_id" VARCHAR(36) NOT NULL,
    "group_id" VARCHAR(36) NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "description" TEXT,
    "target_level" INTEGER,
    "status" "lumina"."SkillDashboardStatus" NOT NULL DEFAULT 'ACTIVE',
    "display_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "skills_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "lumina"."skill_assessments" (
    "id" VARCHAR(36) NOT NULL,
    "employee_id" VARCHAR(20) NOT NULL,
    "skill_id" VARCHAR(36) NOT NULL,
    "year" INTEGER NOT NULL,
    "quarter" "lumina"."SkillQuarter" NOT NULL,
    "level" INTEGER NOT NULL,
    "target_level_snapshot" INTEGER,
    "note" VARCHAR(2000),
    "assessed_by" VARCHAR(20) NOT NULL,
    "assessed_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "skill_assessments_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "lumina"."skill_period_locks" (
    "id" VARCHAR(36) NOT NULL,
    "year" INTEGER NOT NULL,
    "quarter" "lumina"."SkillQuarter" NOT NULL,
    "is_locked" BOOLEAN NOT NULL DEFAULT false,
    "locked_at" TIMESTAMPTZ,
    "locked_by" VARCHAR(20),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "skill_period_locks_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "lumina"."skill_audit_logs" (
    "id" VARCHAR(36) NOT NULL,
    "entity_type" VARCHAR(40) NOT NULL,
    "entity_id" VARCHAR(36) NOT NULL,
    "action" VARCHAR(30) NOT NULL,
    "year" INTEGER,
    "quarter" "lumina"."SkillQuarter",
    "before_data" JSONB,
    "after_data" JSONB,
    "changed_by" VARCHAR(20) NOT NULL,
    "changed_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "skill_audit_logs_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "capability_frameworks_code_key" ON "lumina"."capability_frameworks"("code");
CREATE UNIQUE INDEX "capability_groups_framework_id_code_key" ON "lumina"."capability_groups"("framework_id", "code");
CREATE UNIQUE INDEX "skills_framework_id_code_key" ON "lumina"."skills"("framework_id", "code");
CREATE UNIQUE INDEX "skills_group_id_code_key" ON "lumina"."skills"("group_id", "code");
CREATE UNIQUE INDEX "skill_assessments_employee_id_skill_id_year_quarter_key" ON "lumina"."skill_assessments"("employee_id", "skill_id", "year", "quarter");
CREATE UNIQUE INDEX "skill_period_locks_year_quarter_key" ON "lumina"."skill_period_locks"("year", "quarter");

CREATE INDEX "capability_groups_framework_id_status_display_order_idx" ON "lumina"."capability_groups"("framework_id", "status", "display_order");
CREATE INDEX "skills_group_id_status_display_order_idx" ON "lumina"."skills"("group_id", "status", "display_order");
CREATE INDEX "skills_framework_id_status_idx" ON "lumina"."skills"("framework_id", "status");
CREATE INDEX "skill_assessments_year_quarter_idx" ON "lumina"."skill_assessments"("year", "quarter");
CREATE INDEX "skill_assessments_skill_id_year_quarter_idx" ON "lumina"."skill_assessments"("skill_id", "year", "quarter");
CREATE INDEX "skill_assessments_employee_id_year_quarter_idx" ON "lumina"."skill_assessments"("employee_id", "year", "quarter");
CREATE INDEX "skill_audit_logs_entity_type_entity_id_changed_at_idx" ON "lumina"."skill_audit_logs"("entity_type", "entity_id", "changed_at" DESC);

ALTER TABLE "lumina"."capability_groups" ADD CONSTRAINT "capability_groups_target_level_check"
    CHECK ("target_level" IS NULL OR ("target_level" >= 0 AND "target_level" <= 5));
ALTER TABLE "lumina"."capability_groups" ADD CONSTRAINT "capability_groups_display_order_check"
    CHECK ("display_order" >= 0);
ALTER TABLE "lumina"."skills" ADD CONSTRAINT "skills_target_level_check"
    CHECK ("target_level" IS NULL OR ("target_level" >= 0 AND "target_level" <= 5));
ALTER TABLE "lumina"."skills" ADD CONSTRAINT "skills_display_order_check"
    CHECK ("display_order" >= 0);
ALTER TABLE "lumina"."skill_assessments" ADD CONSTRAINT "skill_assessments_level_check"
    CHECK ("level" >= 0 AND "level" <= 5);
ALTER TABLE "lumina"."skill_assessments" ADD CONSTRAINT "skill_assessments_target_snapshot_check"
    CHECK ("target_level_snapshot" IS NULL OR ("target_level_snapshot" >= 0 AND "target_level_snapshot" <= 5));
ALTER TABLE "lumina"."skill_assessments" ADD CONSTRAINT "skill_assessments_year_check"
    CHECK ("year" >= 2000 AND "year" <= 2100);
ALTER TABLE "lumina"."skill_period_locks" ADD CONSTRAINT "skill_period_locks_year_check"
    CHECK ("year" >= 2000 AND "year" <= 2100);

ALTER TABLE "lumina"."capability_groups" ADD CONSTRAINT "capability_groups_framework_id_fkey"
    FOREIGN KEY ("framework_id") REFERENCES "lumina"."capability_frameworks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "lumina"."skills" ADD CONSTRAINT "skills_framework_id_fkey"
    FOREIGN KEY ("framework_id") REFERENCES "lumina"."capability_frameworks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "lumina"."skills" ADD CONSTRAINT "skills_group_id_fkey"
    FOREIGN KEY ("group_id") REFERENCES "lumina"."capability_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "lumina"."skill_assessments" ADD CONSTRAINT "skill_assessments_employee_id_fkey"
    FOREIGN KEY ("employee_id") REFERENCES "lumina"."Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "lumina"."skill_assessments" ADD CONSTRAINT "skill_assessments_skill_id_fkey"
    FOREIGN KEY ("skill_id") REFERENCES "lumina"."skills"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "lumina"."skill_assessments" ADD CONSTRAINT "skill_assessments_assessed_by_fkey"
    FOREIGN KEY ("assessed_by") REFERENCES "lumina"."Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "lumina"."skill_period_locks" ADD CONSTRAINT "skill_period_locks_locked_by_fkey"
    FOREIGN KEY ("locked_by") REFERENCES "lumina"."Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "lumina"."skill_audit_logs" ADD CONSTRAINT "skill_audit_logs_changed_by_fkey"
    FOREIGN KEY ("changed_by") REFERENCES "lumina"."Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
