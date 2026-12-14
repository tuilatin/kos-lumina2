-- CreateTable
CREATE TABLE "lumina"."employee_capability_groups" (
    "id" VARCHAR(36) NOT NULL,
    "employee_id" VARCHAR(20) NOT NULL,
    "group_id" VARCHAR(36) NOT NULL,
    "assigned_by" VARCHAR(20),
    "assigned_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "employee_capability_groups_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "employee_capability_groups_employee_id_group_id_key" ON "lumina"."employee_capability_groups"("employee_id", "group_id");

-- CreateIndex
CREATE INDEX "employee_capability_groups_group_id_idx" ON "lumina"."employee_capability_groups"("group_id");

-- CreateIndex
CREATE INDEX "employee_capability_groups_employee_id_idx" ON "lumina"."employee_capability_groups"("employee_id");

-- AddForeignKey
ALTER TABLE "lumina"."employee_capability_groups" ADD CONSTRAINT "employee_capability_groups_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "lumina"."Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lumina"."employee_capability_groups" ADD CONSTRAINT "employee_capability_groups_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "lumina"."capability_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lumina"."employee_capability_groups" ADD CONSTRAINT "employee_capability_groups_assigned_by_fkey" FOREIGN KEY ("assigned_by") REFERENCES "lumina"."Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;
