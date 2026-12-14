-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "analytics";

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "lumina";

-- CreateTable
CREATE TABLE "analytics"."DimOpportunity" (
    "id" TEXT NOT NULL,
    "crmId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "stage" TEXT NOT NULL,
    "value" DECIMAL(15,2),
    "estimatedCost" DECIMAL(15,2),
    "probability" INTEGER,
    "ownerName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DimOpportunity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "analytics"."FactCashFlow" (
    "id" TEXT NOT NULL,
    "erpId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "projectCode" TEXT,
    "amount" DECIMAL(15,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'VND',
    "transactionDate" TIMESTAMP(3) NOT NULL,
    "category" TEXT,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FactCashFlow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lumina"."Squad" (
    "id" VARCHAR(20) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "description" TEXT,
    "leadEmployeeId" VARCHAR(20),

    CONSTRAINT "Squad_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lumina"."Chapter" (
    "id" VARCHAR(20) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "description" TEXT,
    "leadEmployeeId" VARCHAR(20),

    CONSTRAINT "Chapter_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lumina"."Tribe" (
    "id" VARCHAR(20) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "description" TEXT,
    "leadEmployeeId" VARCHAR(20),

    CONSTRAINT "Tribe_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lumina"."TribeSquad" (
    "tribeId" VARCHAR(20) NOT NULL,
    "squadId" VARCHAR(20) NOT NULL,

    CONSTRAINT "TribeSquad_pkey" PRIMARY KEY ("tribeId","squadId")
);

-- CreateTable
CREATE TABLE "lumina"."Client" (
    "id" VARCHAR(20) NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "officialName" VARCHAR(255),
    "country" VARCHAR(100),
    "accountManagerId" VARCHAR(20),

    CONSTRAINT "Client_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lumina"."Employee" (
    "id" VARCHAR(20) NOT NULL,
    "fullName" VARCHAR(255) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "jobTitle" VARCHAR(100),
    "department" VARCHAR(100),
    "squadId" VARCHAR(20),
    "chapterId" VARCHAR(20),
    "level" VARCHAR(20),
    "seniority" DECIMAL(4,2),
    "startDate" DATE,
    "endDate" DATE,
    "typeName" VARCHAR(50),
    "role" VARCHAR(50),

    CONSTRAINT "Employee_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lumina"."Project" (
    "id" VARCHAR(20) NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "clientId" VARCHAR(20),
    "startDate" DATE,
    "endDate" DATE,
    "status" VARCHAR(30),
    "type" VARCHAR(50),
    "subType" VARCHAR(50),
    "squadId" VARCHAR(20),
    "pmId" VARCHAR(20),
    "amId" VARCHAR(20),
    "dmId" VARCHAR(20),
    "reportType" VARCHAR(30),
    "createdById" VARCHAR(20),
    "saleMd" DECIMAL(10,2),
    "allocMd" DECIMAL(10,2),
    "totalCostMd" DECIMAL(10,2),
    "expenseMd" DECIMAL(10,2),

    CONSTRAINT "Project_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lumina"."ProjectDescription" (
    "id" SERIAL NOT NULL,
    "projectId" VARCHAR(20) NOT NULL,
    "opportunity" TEXT,
    "solution" TEXT,
    "objective" TEXT,

    CONSTRAINT "ProjectDescription_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lumina"."Contract" (
    "id" VARCHAR(100) NOT NULL,
    "clientId" VARCHAR(20),
    "projectId" VARCHAR(20),
    "salesMd" DECIMAL(10,2),

    CONSTRAINT "Contract_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lumina"."Payment" (
    "id" SERIAL NOT NULL,
    "contractId" VARCHAR(100),
    "projectId" VARCHAR(20),
    "milestoneCode" VARCHAR(50),
    "clientName" VARCHAR(255),
    "paymentName" TEXT,
    "paymentType" VARCHAR(50),
    "paymentStatus" VARCHAR(30),
    "invoiceDate" DATE,
    "paymentDate" DATE,
    "salesMd" DECIMAL(10,2),

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lumina"."Allocation" (
    "id" VARCHAR(20) NOT NULL,
    "projectId" VARCHAR(20),
    "employeeId" VARCHAR(20),
    "role" VARCHAR(50),
    "startDate" DATE,
    "endDate" DATE,
    "workload" DECIMAL(5,2),
    "seniority" DECIMAL(4,2),
    "planMd" DECIMAL(10,2),
    "spentMd" DECIMAL(10,2),
    "remainMd" DECIMAL(10,2),
    "planSrMd" DECIMAL(10,2),
    "bookingStatus" VARCHAR(30),
    "isLocked" BOOLEAN NOT NULL DEFAULT false,
    "budgetRequestId" VARCHAR(20),
    "note" TEXT,

    CONSTRAINT "Allocation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lumina"."AllocClaim" (
    "id" VARCHAR(20) NOT NULL,
    "projectId" VARCHAR(20),
    "employeeId" VARCHAR(20),
    "planStart" DATE,
    "planEnd" DATE,
    "planWorkload" DECIMAL(5,2),
    "claimStart" DATE,
    "claimEnd" DATE,
    "claimWorkload" DECIMAL(5,2),
    "status" VARCHAR(20),
    "role" VARCHAR(50),
    "note" TEXT,
    "approvalNote" TEXT,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AllocClaim_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lumina"."Milestone" (
    "id" VARCHAR(20) NOT NULL,
    "projectId" VARCHAR(20),
    "deliverableName" VARCHAR(255),
    "startDate" DATE,
    "endDate" DATE,
    "deliveryStatus" VARCHAR(30),
    "acceptanceCriteria" TEXT,
    "invoiceDate" DATE,
    "paymentStatus" VARCHAR(30),
    "paymentMilestone" VARCHAR(100),

    CONSTRAINT "Milestone_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lumina"."RaidItem" (
    "id" VARCHAR(20) NOT NULL,
    "squadId" VARCHAR(20),
    "projectId" VARCHAR(20),
    "phase" VARCHAR(50),
    "raidType" VARCHAR(20),
    "category" VARCHAR(50),
    "description" TEXT,
    "impact" VARCHAR(20),
    "likelihood" VARCHAR(50),
    "mitigation" TEXT,
    "ownerId" VARCHAR(20),
    "status" VARCHAR(20),
    "createdAt" DATE,
    "startDate" DATE,
    "targetEndDate" DATE,
    "evidenceLink" TEXT,
    "lastUpdate" DATE,

    CONSTRAINT "RaidItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lumina"."PnlReport" (
    "id" VARCHAR(20) NOT NULL,
    "projectId" VARCHAR(20),
    "squadId" VARCHAR(20),
    "weekReport" VARCHAR(20),
    "submitDate" DATE,
    "totalRevenueMd" DECIMAL(10,2),
    "totalBudgetMd" DECIMAL(10,2),
    "totalPlanCostMd" DECIMAL(10,2),
    "kdPlanCostMd" DECIMAL(10,2),
    "nonKdPlanCostMd" DECIMAL(10,2),
    "spentCostMd" DECIMAL(10,2),
    "remainingPlanCostMd" DECIMAL(10,2),
    "grossProfitMd" DECIMAL(10,2),
    "profitMarginPct" DECIMAL(5,2),
    "pctCompleted" DECIMAL(5,2),

    CONSTRAINT "PnlReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lumina"."WeeklyReport" (
    "id" VARCHAR(20) NOT NULL,
    "projectId" VARCHAR(20),
    "pmId" VARCHAR(20),
    "weekReport" VARCHAR(20),
    "pnlStatus" VARCHAR(20),
    "raidStatus" VARCHAR(20),
    "allocationStatus" VARCHAR(20),
    "milestoneStatus" VARCHAR(20),
    "sentStatus" VARCHAR(20),
    "sentTime" TIMESTAMPTZ,

    CONSTRAINT "WeeklyReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lumina"."ActionItem" (
    "id" VARCHAR(20) NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "description" TEXT,
    "picId" VARCHAR(20),
    "targetTable" VARCHAR(50),
    "targetId" VARCHAR(20),
    "projectId" VARCHAR(20),
    "actionType" VARCHAR(30),
    "priority" VARCHAR(20),
    "status" VARCHAR(20),
    "createdAt" TIMESTAMPTZ,
    "updatedAt" TIMESTAMPTZ,
    "note" TEXT,

    CONSTRAINT "ActionItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lumina"."Budget" (
    "id" VARCHAR(20) NOT NULL,
    "projectId" VARCHAR(20),
    "requestById" VARCHAR(20),
    "requestToId" VARCHAR(20),
    "approvedById" VARCHAR(20),
    "createdDate" DATE,
    "requestDate" DATE,
    "approvedDate" DATE,
    "status" VARCHAR(20),
    "allocMd" DECIMAL(10,2),
    "note" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Budget_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lumina"."BudgetSnapshot" (
    "id" VARCHAR(20) NOT NULL,
    "budgetId" VARCHAR(20),
    "version" INTEGER NOT NULL,
    "data" JSONB NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" VARCHAR(20),

    CONSTRAINT "BudgetSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lumina"."Expense" (
    "id" VARCHAR(20) NOT NULL,
    "projectId" VARCHAR(20),
    "squadId" VARCHAR(20),
    "expenseType" VARCHAR(100),
    "expenseName" VARCHAR(100),
    "contractCode" VARCHAR(50),
    "description" TEXT,
    "paymentDate" DATE,
    "paymentStatus" VARCHAR(30),
    "amountVnd" DECIMAL(15,2),
    "amountUsd" DECIMAL(15,2),
    "usdRate" DECIMAL(10,2),
    "convertedSrMd" DECIMAL(10,2),

    CONSTRAINT "Expense_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lumina"."Logwork" (
    "id" VARCHAR(20) NOT NULL,
    "employeeId" VARCHAR(20),
    "projectId" VARCHAR(20),
    "date" DATE,
    "effort" DECIMAL(4,2),
    "note" TEXT,
    "seniority" DECIMAL(4,2),
    "srMd" DECIMAL(10,2),
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Logwork_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lumina"."web_permissions" (
    "id" SERIAL NOT NULL,
    "role" VARCHAR(50) NOT NULL,
    "resource" VARCHAR(50) NOT NULL,
    "action" VARCHAR(20) NOT NULL,
    "scope" VARCHAR(30),
    "description" TEXT,

    CONSTRAINT "web_permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lumina"."config" (
    "key" VARCHAR(50) NOT NULL,
    "value" JSONB NOT NULL,

    CONSTRAINT "config_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "lumina"."sync_history" (
    "id" VARCHAR(36) NOT NULL,
    "sheetId" VARCHAR(50) NOT NULL,
    "status" VARCHAR(20) NOT NULL,
    "attempt" INTEGER NOT NULL DEFAULT 1,
    "startedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMPTZ,
    "durationMs" INTEGER,
    "totalRows" INTEGER,
    "syncedCount" INTEGER,
    "skippedCount" INTEGER,
    "deletedCount" INTEGER,
    "error" TEXT,
    "triggeredBy" VARCHAR(50),

    CONSTRAINT "sync_history_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DimOpportunity_crmId_key" ON "analytics"."DimOpportunity"("crmId");

-- CreateIndex
CREATE UNIQUE INDEX "FactCashFlow_erpId_key" ON "analytics"."FactCashFlow"("erpId");

-- CreateIndex
CREATE UNIQUE INDEX "Employee_email_key" ON "lumina"."Employee"("email");

-- CreateIndex
CREATE INDEX "Project_pmId_idx" ON "lumina"."Project"("pmId");

-- CreateIndex
CREATE INDEX "Project_squadId_idx" ON "lumina"."Project"("squadId");

-- CreateIndex
CREATE INDEX "Project_status_idx" ON "lumina"."Project"("status");

-- CreateIndex
CREATE INDEX "Project_startDate_idx" ON "lumina"."Project"("startDate");

-- CreateIndex
CREATE UNIQUE INDEX "ProjectDescription_projectId_key" ON "lumina"."ProjectDescription"("projectId");

-- CreateIndex
CREATE INDEX "Payment_projectId_idx" ON "lumina"."Payment"("projectId");

-- CreateIndex
CREATE INDEX "Payment_paymentStatus_idx" ON "lumina"."Payment"("paymentStatus");

-- CreateIndex
CREATE INDEX "Payment_invoiceDate_idx" ON "lumina"."Payment"("invoiceDate");

-- CreateIndex
CREATE INDEX "Allocation_projectId_idx" ON "lumina"."Allocation"("projectId");

-- CreateIndex
CREATE INDEX "Allocation_employeeId_idx" ON "lumina"."Allocation"("employeeId");

-- CreateIndex
CREATE INDEX "Allocation_startDate_idx" ON "lumina"."Allocation"("startDate");

-- CreateIndex
CREATE INDEX "AllocClaim_projectId_idx" ON "lumina"."AllocClaim"("projectId");

-- CreateIndex
CREATE INDEX "AllocClaim_employeeId_idx" ON "lumina"."AllocClaim"("employeeId");

-- CreateIndex
CREATE INDEX "AllocClaim_status_idx" ON "lumina"."AllocClaim"("status");

-- CreateIndex
CREATE INDEX "Milestone_projectId_idx" ON "lumina"."Milestone"("projectId");

-- CreateIndex
CREATE INDEX "Milestone_endDate_idx" ON "lumina"."Milestone"("endDate");

-- CreateIndex
CREATE INDEX "RaidItem_projectId_idx" ON "lumina"."RaidItem"("projectId");

-- CreateIndex
CREATE INDEX "RaidItem_status_impact_idx" ON "lumina"."RaidItem"("status", "impact");

-- CreateIndex
CREATE INDEX "RaidItem_ownerId_idx" ON "lumina"."RaidItem"("ownerId");

-- CreateIndex
CREATE INDEX "WeeklyReport_projectId_weekReport_idx" ON "lumina"."WeeklyReport"("projectId", "weekReport");

-- CreateIndex
CREATE INDEX "WeeklyReport_weekReport_idx" ON "lumina"."WeeklyReport"("weekReport");

-- CreateIndex
CREATE INDEX "ActionItem_projectId_idx" ON "lumina"."ActionItem"("projectId");

-- CreateIndex
CREATE INDEX "ActionItem_status_idx" ON "lumina"."ActionItem"("status");

-- CreateIndex
CREATE INDEX "ActionItem_picId_idx" ON "lumina"."ActionItem"("picId");

-- CreateIndex
CREATE INDEX "Budget_projectId_idx" ON "lumina"."Budget"("projectId");

-- CreateIndex
CREATE INDEX "Budget_status_idx" ON "lumina"."Budget"("status");

-- CreateIndex
CREATE INDEX "Expense_projectId_idx" ON "lumina"."Expense"("projectId");

-- CreateIndex
CREATE INDEX "Expense_paymentStatus_idx" ON "lumina"."Expense"("paymentStatus");

-- CreateIndex
CREATE INDEX "Logwork_employeeId_date_idx" ON "lumina"."Logwork"("employeeId", "date");

-- CreateIndex
CREATE INDEX "Logwork_projectId_date_idx" ON "lumina"."Logwork"("projectId", "date");

-- CreateIndex
CREATE INDEX "sync_history_sheetId_startedAt_idx" ON "lumina"."sync_history"("sheetId", "startedAt");

-- CreateIndex
CREATE INDEX "sync_history_status_idx" ON "lumina"."sync_history"("status");

-- AddForeignKey
ALTER TABLE "lumina"."Squad" ADD CONSTRAINT "Squad_leadEmployeeId_fkey" FOREIGN KEY ("leadEmployeeId") REFERENCES "lumina"."Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lumina"."Chapter" ADD CONSTRAINT "Chapter_leadEmployeeId_fkey" FOREIGN KEY ("leadEmployeeId") REFERENCES "lumina"."Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lumina"."Tribe" ADD CONSTRAINT "Tribe_leadEmployeeId_fkey" FOREIGN KEY ("leadEmployeeId") REFERENCES "lumina"."Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lumina"."TribeSquad" ADD CONSTRAINT "TribeSquad_tribeId_fkey" FOREIGN KEY ("tribeId") REFERENCES "lumina"."Tribe"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lumina"."TribeSquad" ADD CONSTRAINT "TribeSquad_squadId_fkey" FOREIGN KEY ("squadId") REFERENCES "lumina"."Squad"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lumina"."Client" ADD CONSTRAINT "Client_accountManagerId_fkey" FOREIGN KEY ("accountManagerId") REFERENCES "lumina"."Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lumina"."Employee" ADD CONSTRAINT "Employee_squadId_fkey" FOREIGN KEY ("squadId") REFERENCES "lumina"."Squad"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lumina"."Employee" ADD CONSTRAINT "Employee_chapterId_fkey" FOREIGN KEY ("chapterId") REFERENCES "lumina"."Chapter"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lumina"."Project" ADD CONSTRAINT "Project_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "lumina"."Client"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lumina"."Project" ADD CONSTRAINT "Project_squadId_fkey" FOREIGN KEY ("squadId") REFERENCES "lumina"."Squad"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lumina"."Project" ADD CONSTRAINT "Project_pmId_fkey" FOREIGN KEY ("pmId") REFERENCES "lumina"."Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lumina"."Project" ADD CONSTRAINT "Project_amId_fkey" FOREIGN KEY ("amId") REFERENCES "lumina"."Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lumina"."Project" ADD CONSTRAINT "Project_dmId_fkey" FOREIGN KEY ("dmId") REFERENCES "lumina"."Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lumina"."Project" ADD CONSTRAINT "Project_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "lumina"."Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lumina"."ProjectDescription" ADD CONSTRAINT "ProjectDescription_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "lumina"."Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lumina"."Contract" ADD CONSTRAINT "Contract_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "lumina"."Client"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lumina"."Contract" ADD CONSTRAINT "Contract_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "lumina"."Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lumina"."Payment" ADD CONSTRAINT "Payment_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "lumina"."Contract"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lumina"."Payment" ADD CONSTRAINT "Payment_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "lumina"."Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lumina"."Allocation" ADD CONSTRAINT "Allocation_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "lumina"."Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lumina"."Allocation" ADD CONSTRAINT "Allocation_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "lumina"."Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lumina"."Allocation" ADD CONSTRAINT "Allocation_budgetRequestId_fkey" FOREIGN KEY ("budgetRequestId") REFERENCES "lumina"."Budget"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lumina"."AllocClaim" ADD CONSTRAINT "AllocClaim_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "lumina"."Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lumina"."Milestone" ADD CONSTRAINT "Milestone_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "lumina"."Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lumina"."RaidItem" ADD CONSTRAINT "RaidItem_squadId_fkey" FOREIGN KEY ("squadId") REFERENCES "lumina"."Squad"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lumina"."RaidItem" ADD CONSTRAINT "RaidItem_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "lumina"."Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lumina"."RaidItem" ADD CONSTRAINT "RaidItem_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "lumina"."Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lumina"."PnlReport" ADD CONSTRAINT "PnlReport_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "lumina"."Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lumina"."PnlReport" ADD CONSTRAINT "PnlReport_squadId_fkey" FOREIGN KEY ("squadId") REFERENCES "lumina"."Squad"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lumina"."WeeklyReport" ADD CONSTRAINT "WeeklyReport_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "lumina"."Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lumina"."WeeklyReport" ADD CONSTRAINT "WeeklyReport_pmId_fkey" FOREIGN KEY ("pmId") REFERENCES "lumina"."Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lumina"."ActionItem" ADD CONSTRAINT "ActionItem_picId_fkey" FOREIGN KEY ("picId") REFERENCES "lumina"."Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lumina"."ActionItem" ADD CONSTRAINT "ActionItem_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "lumina"."Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lumina"."Budget" ADD CONSTRAINT "Budget_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "lumina"."Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lumina"."Budget" ADD CONSTRAINT "Budget_requestById_fkey" FOREIGN KEY ("requestById") REFERENCES "lumina"."Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lumina"."Budget" ADD CONSTRAINT "Budget_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "lumina"."Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lumina"."BudgetSnapshot" ADD CONSTRAINT "BudgetSnapshot_budgetId_fkey" FOREIGN KEY ("budgetId") REFERENCES "lumina"."Budget"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lumina"."BudgetSnapshot" ADD CONSTRAINT "BudgetSnapshot_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "lumina"."Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lumina"."Expense" ADD CONSTRAINT "Expense_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "lumina"."Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lumina"."Expense" ADD CONSTRAINT "Expense_squadId_fkey" FOREIGN KEY ("squadId") REFERENCES "lumina"."Squad"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lumina"."Logwork" ADD CONSTRAINT "Logwork_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "lumina"."Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lumina"."Logwork" ADD CONSTRAINT "Logwork_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "lumina"."Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

