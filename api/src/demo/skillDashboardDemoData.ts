import type { Prisma, SkillDashboardStatus, SkillQuarter } from '@prisma/client';

export interface SkillPeriod {
  year: number;
  quarter: SkillQuarter;
}

const QUARTERS: SkillQuarter[] = ['Q1', 'Q2', 'Q3', 'Q4'];

export function getQuarterFromDate(date: Date): SkillPeriod {
  const month = date.getUTCMonth();
  const quarterIndex = Math.floor(month / 3);
  return {
    year: date.getUTCFullYear(),
    quarter: QUARTERS[quarterIndex] ?? 'Q1',
  };
}

export function shiftQuarter(period: SkillPeriod, deltaQuarters: number): SkillPeriod {
  const startIndex = period.year * 4 + QUARTERS.indexOf(period.quarter);
  const nextIndex = startIndex + deltaQuarters;
  const year = Math.floor(nextIndex / 4);
  const qIndex = ((nextIndex % 4) + 4) % 4;
  return {
    year,
    quarter: QUARTERS[qIndex] ?? 'Q1',
  };
}

export function buildSkillDashboardDemoData(now: Date) {
  const date = (offsetDays: number) =>
    new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offsetDays));

  const currentPeriod = getQuarterFromDate(now);
  const prevPeriod1 = shiftQuarter(currentPeriod, -1);
  const prevPeriod2 = shiftQuarter(currentPeriod, -2);
  const prevPeriod3 = shiftQuarter(currentPeriod, -3);

  // Additional synthetic demo engineers (IDs <= 20 chars, @example.test emails, Full-time)
  const extraEmployees = [
    {
      id: 'DEMO-ENG-01',
      email: 'demo-eng-01@example.test',
      fullName: 'Demo Alex Rivera',
      role: 'Employee',
      squadId: 'DEMO-SQUAD-A',
      chapterId: 'DEMO-CHAPTER',
      jobTitle: 'Senior AI Engineer',
      department: 'Demo Delivery',
      typeName: 'Full-time',
      startDate: date(-180),
      endDate: null,
      seniority: 3,
    },
    {
      id: 'DEMO-ENG-02',
      email: 'demo-eng-02@example.test',
      fullName: 'Demo Elena Rostova',
      role: 'Employee',
      squadId: 'DEMO-SQUAD-A',
      chapterId: 'DEMO-CHAPTER',
      jobTitle: 'Software Engineer',
      department: 'Demo Delivery',
      typeName: 'Full-time',
      startDate: date(-150),
      endDate: null,
      seniority: 2,
    },
    {
      id: 'DEMO-ENG-03',
      email: 'demo-eng-03@example.test',
      fullName: 'Demo Liam Chen',
      role: 'Employee',
      squadId: 'DEMO-SQUAD-B',
      chapterId: 'DEMO-CHAPTER',
      jobTitle: 'Data Engineer',
      department: 'Demo Delivery',
      typeName: 'Full-time',
      startDate: date(-120),
      endDate: null,
      seniority: 2,
    },
  ];

  const frameworks: Prisma.CapabilityFrameworkCreateManyInput[] = [
    {
      id: 'DEMO-FW-V1',
      code: 'ENGINEERING',
      name: 'Lumina Engineering Capability Framework',
      description: 'Unified technical competency framework for synthetic demo engineering teams.',
      version: '1.0',
      status: 'ACTIVE' as SkillDashboardStatus,
      createdAt: date(-180),
      updatedAt: date(-10),
    },
    {
      id: 'DEMO-FW-LEGACY',
      code: 'LEGACY_2024',
      name: 'Legacy Competency Framework',
      description: 'Archived previous framework retained for historical reference only.',
      version: '0.9',
      status: 'INACTIVE' as SkillDashboardStatus,
      createdAt: date(-365),
      updatedAt: date(-180),
    },
  ];

  const capabilityGroups: Prisma.CapabilityGroupCreateManyInput[] = [
    {
      id: 'DEMO-GRP-DATA',
      frameworkId: 'DEMO-FW-V1',
      code: 'GRP-DATA',
      name: 'Data Engineering',
      description: 'Core data pipelines, stream processing, and analytics storage infrastructure.',
      targetLevel: 4,
      status: 'ACTIVE',
      displayOrder: 1,
      createdAt: date(-180),
      updatedAt: date(-15),
    },
    {
      id: 'DEMO-GRP-AI',
      frameworkId: 'DEMO-FW-V1',
      code: 'GRP-AI',
      name: 'Agentic AI & FDE',
      description:
        'Competencies in building AI Agent systems, RAG architectures, LLM evaluation, and Forward-Deployed Engineering.',
      targetLevel: 4,
      status: 'ACTIVE',
      displayOrder: 2,
      createdAt: date(-180),
      updatedAt: date(-10),
    },
    {
      id: 'DEMO-GRP-SWE',
      frameworkId: 'DEMO-FW-V1',
      code: 'GRP-SWE',
      name: 'Software Engineering',
      description: 'Modern full-stack web technologies, distributed services, and clean architecture.',
      targetLevel: 3,
      status: 'ACTIVE',
      displayOrder: 3,
      createdAt: date(-180),
      updatedAt: date(-20),
    },
    {
      id: 'DEMO-GRP-ARCH',
      frameworkId: 'DEMO-FW-V1',
      code: 'GRP-ARCH',
      name: 'Solution Architecture',
      description: 'Cloud topology, scalability planning, and security compliance (uses fallback target from active skills).',
      targetLevel: null, // Tests Target Fallback calculation from active skills
      status: 'ACTIVE',
      displayOrder: 4,
      createdAt: date(-180),
      updatedAt: date(-20),
    },
    {
      id: 'DEMO-GRP-MVP',
      frameworkId: 'DEMO-FW-V1',
      code: 'GRP-MVP',
      name: 'MVP Delivery',
      description: 'Rapid client proof-of-concept creation and validation cycles (unassessed group fixture).',
      targetLevel: 3,
      status: 'ACTIVE',
      displayOrder: 5,
      createdAt: date(-90),
      updatedAt: date(-30),
    },
  ];

  const skills: Prisma.SkillCreateManyInput[] = [
    // Data Engineering (3 active)
    {
      id: 'DEMO-SKL-DATA-01',
      frameworkId: 'DEMO-FW-V1',
      groupId: 'DEMO-GRP-DATA',
      code: 'SKL-DATA-01',
      name: 'SQL & Query Optimization',
      description: 'Relational modeling, indexing strategies, and query plan tuning.',
      targetLevel: 4,
      status: 'ACTIVE',
      displayOrder: 1,
      createdAt: date(-180),
      updatedAt: date(-15),
    },
    {
      id: 'DEMO-SKL-DATA-02',
      frameworkId: 'DEMO-FW-V1',
      groupId: 'DEMO-GRP-DATA',
      code: 'SKL-DATA-02',
      name: 'ETL & Data Warehousing',
      description: 'Batch and streaming data warehouse modeling and orchestration.',
      targetLevel: 3,
      status: 'ACTIVE',
      displayOrder: 2,
      createdAt: date(-180),
      updatedAt: date(-15),
    },
    {
      id: 'DEMO-SKL-DATA-03',
      frameworkId: 'DEMO-FW-V1',
      groupId: 'DEMO-GRP-DATA',
      code: 'SKL-DATA-03',
      name: 'Stream Processing',
      description: 'Real-time event streaming and distributed pub-sub messaging.',
      targetLevel: 3,
      status: 'ACTIVE',
      displayOrder: 3,
      createdAt: date(-180),
      updatedAt: date(-15),
    },
    // Agentic AI & FDE (4 active + 1 inactive with history)
    {
      id: 'DEMO-SKL-AI-01',
      frameworkId: 'DEMO-FW-V1',
      groupId: 'DEMO-GRP-AI',
      code: 'SKL-AI-01',
      name: 'Prompt & Context Engineering',
      description: 'Prompt structuring, context window budgeting, and system guardrails.',
      targetLevel: 4,
      status: 'ACTIVE',
      displayOrder: 1,
      createdAt: date(-180),
      updatedAt: date(-10),
    },
    {
      id: 'DEMO-SKL-AI-02',
      frameworkId: 'DEMO-FW-V1',
      groupId: 'DEMO-GRP-AI',
      code: 'SKL-AI-02',
      name: 'RAG Architecture',
      description: 'Dense retrieval, hybrid search, vector indexing, and semantic reranking.',
      targetLevel: 4,
      status: 'ACTIVE',
      displayOrder: 2,
      createdAt: date(-180),
      updatedAt: date(-10),
    },
    {
      id: 'DEMO-SKL-AI-03',
      frameworkId: 'DEMO-FW-V1',
      groupId: 'DEMO-GRP-AI',
      code: 'SKL-AI-03',
      name: 'LangGraph & Agents',
      description: 'Stateful multi-agent orchestration and deterministic tool calling.',
      targetLevel: 3,
      status: 'ACTIVE',
      displayOrder: 3,
      createdAt: date(-180),
      updatedAt: date(-10),
    },
    {
      id: 'DEMO-SKL-AI-04',
      frameworkId: 'DEMO-FW-V1',
      groupId: 'DEMO-GRP-AI',
      code: 'SKL-AI-04',
      name: 'LLM Eval & Guardrails',
      description: 'Automated benchmark suites, hallucination guards, and safety evals.',
      targetLevel: 3,
      status: 'ACTIVE',
      displayOrder: 4,
      createdAt: date(-180),
      updatedAt: date(-10),
    },
    {
      id: 'DEMO-SKL-AI-OLD',
      frameworkId: 'DEMO-FW-V1',
      groupId: 'DEMO-GRP-AI',
      code: 'SKL-AI-OLD',
      name: 'Legacy Dialogflow v1 (Deprecated)',
      description: 'Legacy rule-based chatbot intent flows retired after historical assessments.',
      targetLevel: 2,
      status: 'INACTIVE',
      displayOrder: 5,
      createdAt: date(-250),
      updatedAt: date(-60),
    },
    // Software Engineering (3 active)
    {
      id: 'DEMO-SKL-SWE-01',
      frameworkId: 'DEMO-FW-V1',
      groupId: 'DEMO-GRP-SWE',
      code: 'SKL-SWE-01',
      name: 'React, TypeScript & Tailwind',
      description: 'Type-safe frontend architecture and accessible responsive UI.',
      targetLevel: 4,
      status: 'ACTIVE',
      displayOrder: 1,
      createdAt: date(-180),
      updatedAt: date(-20),
    },
    {
      id: 'DEMO-SKL-SWE-02',
      frameworkId: 'DEMO-FW-V1',
      groupId: 'DEMO-GRP-SWE',
      code: 'SKL-SWE-02',
      name: 'Node.js & Express APIs',
      description: 'Resilient REST APIs, Zod validation, and Prisma database modeling.',
      targetLevel: 3,
      status: 'ACTIVE',
      displayOrder: 2,
      createdAt: date(-180),
      updatedAt: date(-20),
    },
    {
      id: 'DEMO-SKL-SWE-03',
      frameworkId: 'DEMO-FW-V1',
      groupId: 'DEMO-GRP-SWE',
      code: 'SKL-SWE-03',
      name: 'CI/CD & DevOps Automation',
      description: 'Containerized workflows, automated checks, and release hygiene.',
      targetLevel: 3,
      status: 'ACTIVE',
      displayOrder: 3,
      createdAt: date(-180),
      updatedAt: date(-20),
    },
    // Solution Architecture (2 active -> fallback group target = avg(4, 3) = 3.5)
    {
      id: 'DEMO-SKL-ARCH-01',
      frameworkId: 'DEMO-FW-V1',
      groupId: 'DEMO-GRP-ARCH',
      code: 'SKL-ARCH-01',
      name: 'Cloud Infrastructure & IAM',
      description: 'Multi-region cloud topology and least-privilege IAM design.',
      targetLevel: 4,
      status: 'ACTIVE',
      displayOrder: 1,
      createdAt: date(-180),
      updatedAt: date(-20),
    },
    {
      id: 'DEMO-SKL-ARCH-02',
      frameworkId: 'DEMO-FW-V1',
      groupId: 'DEMO-GRP-ARCH',
      code: 'SKL-ARCH-02',
      name: 'Security & Zero Trust',
      description: 'Threat modeling, audit trails, and secure service boundaries.',
      targetLevel: 3,
      status: 'ACTIVE',
      displayOrder: 2,
      createdAt: date(-180),
      updatedAt: date(-20),
    },
    // MVP Delivery (1 active, intentionally ZERO assessments)
    {
      id: 'DEMO-SKL-MVP-01',
      frameworkId: 'DEMO-FW-V1',
      groupId: 'DEMO-GRP-MVP',
      code: 'SKL-MVP-01',
      name: 'Rapid Prototyping',
      description: 'Rapid end-to-end validation prototypes for stakeholder demos.',
      targetLevel: 3,
      status: 'ACTIVE',
      displayOrder: 1,
      createdAt: date(-90),
      updatedAt: date(-30),
    },
  ];

  // Helper to construct deterministic assessment records
  const makeAssessment = (
    id: string,
    employeeId: string,
    skillId: string,
    period: SkillPeriod,
    level: number,
    targetLevelSnapshot: number | null,
    note: string | null,
    assessedBy: string,
    offsetDays: number
  ): Prisma.SkillAssessmentCreateManyInput => ({
    id,
    employeeId,
    skillId,
    year: period.year,
    quarter: period.quarter,
    level,
    targetLevelSnapshot,
    note,
    assessedBy,
    assessedAt: date(offsetDays),
    createdAt: date(offsetDays),
    updatedAt: date(offsetDays),
  });

  const skillAssessments: Prisma.SkillAssessmentCreateManyInput[] = [
    // ─── CURRENT QUARTER (OPEN) ────────────────────────────────────────────────
    // Agentic AI & FDE (intentional missing cells: DEMO-ENG-03 missing SKL-AI-04; DEMO-EMPLOYEE missing SKL-AI-02 and level 0 on SKL-AI-04)
    makeAssessment('DEMO-SA-CUR-AI-01', 'DEMO-ENG-01', 'DEMO-SKL-AI-01', currentPeriod, 4, 4, 'Led prompt standardization across synthetic demo modules.', 'DEMO-PMO', -5),
    makeAssessment('DEMO-SA-CUR-AI-02', 'DEMO-ENG-01', 'DEMO-SKL-AI-02', currentPeriod, 3, 4, 'Designed hybrid RAG pipeline; independently tuned reranker thresholds.', 'DEMO-PMO', -5),
    makeAssessment('DEMO-SA-CUR-AI-03', 'DEMO-ENG-01', 'DEMO-SKL-AI-03', currentPeriod, 3, 3, 'Built resilient multi-step agent graphs with fallback nodes.', 'DEMO-PMO', -5),
    makeAssessment('DEMO-SA-CUR-AI-04', 'DEMO-ENG-01', 'DEMO-SKL-AI-04', currentPeriod, 2, 3, 'Implemented baseline offline evals; expanding safety test coverage.', 'DEMO-PMO', -5),

    makeAssessment('DEMO-SA-CUR-AI-05', 'DEMO-ENG-02', 'DEMO-SKL-AI-01', currentPeriod, 3, 4, 'Strong command of structured output prompting.', 'DEMO-PMO', -4),
    makeAssessment('DEMO-SA-CUR-AI-06', 'DEMO-ENG-02', 'DEMO-SKL-AI-02', currentPeriod, 2, 4, 'Solid grasp of vector indexing; needs more chunking optimization practice.', 'DEMO-PMO', -4),
    makeAssessment('DEMO-SA-CUR-AI-07', 'DEMO-ENG-02', 'DEMO-SKL-AI-03', currentPeriod, 2, 3, 'Delivered single-agent tool integration with supervision.', 'DEMO-PMO', -4),
    makeAssessment('DEMO-SA-CUR-AI-08', 'DEMO-ENG-02', 'DEMO-SKL-AI-04', currentPeriod, 1, 3, 'Completed theoretical study of LLM evaluation metrics.', 'DEMO-PMO', -4),

    makeAssessment('DEMO-SA-CUR-AI-09', 'DEMO-ENG-03', 'DEMO-SKL-AI-01', currentPeriod, 2, 4, 'Applies template prompts reliably in data workflows.', 'DEMO-ADMIN', -3),
    makeAssessment('DEMO-SA-CUR-AI-10', 'DEMO-ENG-03', 'DEMO-SKL-AI-02', currentPeriod, 2, 4, 'Built reliable document ingestion pipelines for retrieval.', 'DEMO-ADMIN', -3),
    makeAssessment('DEMO-SA-CUR-AI-11', 'DEMO-ENG-03', 'DEMO-SKL-AI-03', currentPeriod, 1, 3, 'Beginning hands-on exposure to agentic orchestration.', 'DEMO-ADMIN', -3),
    // DEMO-ENG-03 intentionally unassessed on DEMO-SKL-AI-04 (missing cell)

    makeAssessment('DEMO-SA-CUR-AI-12', 'DEMO-EMPLOYEE', 'DEMO-SKL-AI-01', currentPeriod, 2, 4, 'Uses prompt templates effectively in daily tasks.', 'DEMO-ADMIN', -2),
    // DEMO-EMPLOYEE intentionally unassessed on DEMO-SKL-AI-02 (missing cell)
    makeAssessment('DEMO-SA-CUR-AI-13', 'DEMO-EMPLOYEE', 'DEMO-SKL-AI-03', currentPeriod, 2, 3, 'Contributed tool definitions for demo workflows.', 'DEMO-ADMIN', -2),
    makeAssessment('DEMO-SA-CUR-AI-14', 'DEMO-EMPLOYEE', 'DEMO-SKL-AI-04', currentPeriod, 0, 3, 'No prior exposure to LLM evaluation frameworks yet.', 'DEMO-ADMIN', -2),

    // Data Engineering (current quarter)
    makeAssessment('DEMO-SA-CUR-DT-01', 'DEMO-ENG-03', 'DEMO-SKL-DATA-01', currentPeriod, 4, 4, 'Mentors peers on PostgreSQL indexing and query execution plans.', 'DEMO-PMO', -6),
    makeAssessment('DEMO-SA-CUR-DT-02', 'DEMO-ENG-03', 'DEMO-SKL-DATA-02', currentPeriod, 3, 3, 'Maintains reliable incremental ETL pipelines.', 'DEMO-PMO', -6),
    makeAssessment('DEMO-SA-CUR-DT-03', 'DEMO-ENG-03', 'DEMO-SKL-DATA-03', currentPeriod, 2, 3, 'Configured basic event stream consumers.', 'DEMO-PMO', -6),
    makeAssessment('DEMO-SA-CUR-DT-04', 'DEMO-ENG-01', 'DEMO-SKL-DATA-01', currentPeriod, 3, 4, 'Writes complex analytical SQL queries independently.', 'DEMO-PMO', -6),
    makeAssessment('DEMO-SA-CUR-DT-05', 'DEMO-ENG-02', 'DEMO-SKL-DATA-02', currentPeriod, 2, 3, 'Assisted with schema migration scripts.', 'DEMO-PMO', -6),

    // Software Engineering (current quarter — exceeds target)
    makeAssessment('DEMO-SA-CUR-SW-01', 'DEMO-ENG-02', 'DEMO-SKL-SWE-01', currentPeriod, 4, 4, 'Leads React + TypeScript component architecture.', 'DEMO-ADMIN', -7),
    makeAssessment('DEMO-SA-CUR-SW-02', 'DEMO-ENG-02', 'DEMO-SKL-SWE-02', currentPeriod, 4, 3, 'Owns Express + Prisma backend service design.', 'DEMO-ADMIN', -7),
    makeAssessment('DEMO-SA-CUR-SW-03', 'DEMO-EMPLOYEE', 'DEMO-SKL-SWE-01', currentPeriod, 3, 4, 'Builds responsive UI modules independently.', 'DEMO-ADMIN', -7),
    makeAssessment('DEMO-SA-CUR-SW-04', 'DEMO-EMPLOYEE', 'DEMO-SKL-SWE-02', currentPeriod, 3, 3, 'Implements validated API routes cleanly.', 'DEMO-ADMIN', -7),
    makeAssessment('DEMO-SA-CUR-SW-05', 'DEMO-ENG-01', 'DEMO-SKL-SWE-03', currentPeriod, 3, 3, 'Automates CI test suites and container builds.', 'DEMO-ADMIN', -7),

    // Solution Architecture (current quarter — tests fallback targetLevel = avg(4,3) = 3.5)
    makeAssessment('DEMO-SA-CUR-AR-01', 'DEMO-ENG-01', 'DEMO-SKL-ARCH-01', currentPeriod, 3, 4, 'Designs resilient multi-service container topologies.', 'DEMO-ADMIN', -8),
    makeAssessment('DEMO-SA-CUR-AR-02', 'DEMO-ENG-02', 'DEMO-SKL-ARCH-02', currentPeriod, 3, 3, 'Applies RBAC and input validation consistently.', 'DEMO-ADMIN', -8),

    // ─── PREVIOUS QUARTER 1 (LOCKED) ───────────────────────────────────────────
    // Agentic AI & FDE
    makeAssessment('DEMO-SA-P1-AI-01', 'DEMO-ENG-01', 'DEMO-SKL-AI-01', prevPeriod1, 3, 4, 'Strong prompt templates and context caching.', 'DEMO-PMO', -95),
    makeAssessment('DEMO-SA-P1-AI-02', 'DEMO-ENG-02', 'DEMO-SKL-AI-01', prevPeriod1, 2, 4, 'Built reusable prompt modules for support bots.', 'DEMO-PMO', -95),
    makeAssessment('DEMO-SA-P1-AI-03', 'DEMO-ENG-01', 'DEMO-SKL-AI-02', prevPeriod1, 2, 4, 'Initial RAG prototype completed in previous quarter.', 'DEMO-PMO', -95),
    makeAssessment('DEMO-SA-P1-AI-04', 'DEMO-ENG-02', 'DEMO-SKL-AI-02', prevPeriod1, 2, 4, 'Completed vector store training exercises.', 'DEMO-PMO', -95),
    makeAssessment('DEMO-SA-P1-AI-05', 'DEMO-ENG-03', 'DEMO-SKL-AI-02', prevPeriod1, 2, 4, 'Built first batch embedding ingestion script.', 'DEMO-PMO', -95),
    makeAssessment('DEMO-SA-P1-AI-06', 'DEMO-ENG-01', 'DEMO-SKL-AI-03', prevPeriod1, 2, 3, 'Prototyped multi-step agent workflow.', 'DEMO-PMO', -95),
    makeAssessment('DEMO-SA-P1-AI-07', 'DEMO-ENG-01', 'DEMO-SKL-AI-04', prevPeriod1, 2, 3, 'Set up baseline offline eval dataset.', 'DEMO-PMO', -95),
    // Historical assessments on INACTIVE skill DEMO-SKL-AI-OLD
    makeAssessment('DEMO-SA-P1-OLD-01', 'DEMO-ENG-01', 'DEMO-SKL-AI-OLD', prevPeriod1, 3, 2, 'Maintained legacy Dialogflow intents before deprecation.', 'DEMO-PMO', -96),
    makeAssessment('DEMO-SA-P1-OLD-02', 'DEMO-ENG-02', 'DEMO-SKL-AI-OLD', prevPeriod1, 2, 2, 'Supported legacy bot webhook maintenance.', 'DEMO-PMO', -96),
    // Data Engineering
    makeAssessment('DEMO-SA-P1-DT-01', 'DEMO-ENG-03', 'DEMO-SKL-DATA-01', prevPeriod1, 3, 4, 'Improved report query latency by indexing key columns.', 'DEMO-PMO', -97),
    makeAssessment('DEMO-SA-P1-DT-02', 'DEMO-ENG-01', 'DEMO-SKL-DATA-01', prevPeriod1, 3, 4, 'Solid SQL analytics and reporting queries.', 'DEMO-PMO', -97),
    makeAssessment('DEMO-SA-P1-DT-03', 'DEMO-ENG-03', 'DEMO-SKL-DATA-02', prevPeriod1, 3, 3, 'Delivered staging ETL pipelines.', 'DEMO-PMO', -97),
    makeAssessment('DEMO-SA-P1-DT-04', 'DEMO-EMPLOYEE', 'DEMO-SKL-DATA-03', prevPeriod1, 2, 3, 'Supported stream monitoring dashboards.', 'DEMO-PMO', -97),
    // Software Engineering
    makeAssessment('DEMO-SA-P1-SW-01', 'DEMO-ENG-02', 'DEMO-SKL-SWE-01', prevPeriod1, 3, 4, 'Delivered core dashboard UI views.', 'DEMO-ADMIN', -97),
    makeAssessment('DEMO-SA-P1-SW-02', 'DEMO-EMPLOYEE', 'DEMO-SKL-SWE-01', prevPeriod1, 3, 4, 'Maintained shared UI components.', 'DEMO-ADMIN', -97),
    makeAssessment('DEMO-SA-P1-SW-03', 'DEMO-ENG-02', 'DEMO-SKL-SWE-02', prevPeriod1, 3, 3, 'Built REST endpoints with Zod schemas.', 'DEMO-ADMIN', -97),
    makeAssessment('DEMO-SA-P1-SW-04', 'DEMO-ENG-01', 'DEMO-SKL-SWE-03', prevPeriod1, 2, 3, 'Configured CI linting and test pipelines.', 'DEMO-ADMIN', -97),
    // Solution Architecture
    makeAssessment('DEMO-SA-P1-AR-01', 'DEMO-ENG-01', 'DEMO-SKL-ARCH-01', prevPeriod1, 3, 4, 'Reviewed staging cloud network boundaries.', 'DEMO-ADMIN', -98),
    makeAssessment('DEMO-SA-P1-AR-02', 'DEMO-ENG-02', 'DEMO-SKL-ARCH-02', prevPeriod1, 2, 3, 'Completed security review checklist.', 'DEMO-ADMIN', -98),

    // ─── PREVIOUS QUARTER 2 (LOCKED) ───────────────────────────────────────────
    // Agentic AI & FDE
    makeAssessment('DEMO-SA-P2-AI-01', 'DEMO-ENG-01', 'DEMO-SKL-AI-01', prevPeriod2, 3, 3, 'Established prompt engineering conventions.', 'DEMO-ADMIN', -185),
    makeAssessment('DEMO-SA-P2-AI-02', 'DEMO-ENG-01', 'DEMO-SKL-AI-02', prevPeriod2, 2, 3, 'Baseline RAG competency recorded.', 'DEMO-ADMIN', -185),
    makeAssessment('DEMO-SA-P2-AI-03', 'DEMO-ENG-02', 'DEMO-SKL-AI-02', prevPeriod2, 1, 3, 'Started onboarding to retrieval fundamentals.', 'DEMO-ADMIN', -185),
    makeAssessment('DEMO-SA-P2-AI-04', 'DEMO-ENG-01', 'DEMO-SKL-AI-03', prevPeriod2, 2, 3, 'Completed agent orchestration workshop.', 'DEMO-ADMIN', -185),
    makeAssessment('DEMO-SA-P2-OLD-01', 'DEMO-ENG-01', 'DEMO-SKL-AI-OLD', prevPeriod2, 3, 2, 'Primary maintainer of legacy Dialogflow v1 flows.', 'DEMO-ADMIN', -186),
    makeAssessment('DEMO-SA-P2-OLD-02', 'DEMO-EMPLOYEE', 'DEMO-SKL-AI-OLD', prevPeriod2, 1, 2, 'Shadowed legacy chatbot intent updates.', 'DEMO-ADMIN', -186),
    // Data Engineering
    makeAssessment('DEMO-SA-P2-DT-01', 'DEMO-ENG-03', 'DEMO-SKL-DATA-01', prevPeriod2, 3, 3, 'Optimized warehouse reporting queries.', 'DEMO-PMO', -186),
    makeAssessment('DEMO-SA-P2-DT-02', 'DEMO-ENG-03', 'DEMO-SKL-DATA-02', prevPeriod2, 2, 3, 'Built initial incremental load jobs.', 'DEMO-PMO', -186),
    // Software Engineering
    makeAssessment('DEMO-SA-P2-SW-01', 'DEMO-ENG-02', 'DEMO-SKL-SWE-01', prevPeriod2, 3, 3, 'Shipped core React forms and routing.', 'DEMO-ADMIN', -187),
    makeAssessment('DEMO-SA-P2-SW-02', 'DEMO-EMPLOYEE', 'DEMO-SKL-SWE-02', prevPeriod2, 2, 3, 'Implemented CRUD controllers with supervision.', 'DEMO-ADMIN', -187),
    // Solution Architecture
    makeAssessment('DEMO-SA-P2-AR-01', 'DEMO-ENG-01', 'DEMO-SKL-ARCH-01', prevPeriod2, 2, 3, 'Documented container deployment topology.', 'DEMO-ADMIN', -188),
    makeAssessment('DEMO-SA-P2-AR-02', 'DEMO-ENG-02', 'DEMO-SKL-ARCH-02', prevPeriod2, 2, 3, 'Applied baseline RBAC policies.', 'DEMO-ADMIN', -188),

    // ─── PREVIOUS QUARTER 3 (LOCKED — completes all 4 quarters of the year) ─────
    // Agentic AI & FDE
    makeAssessment('DEMO-SA-P3-AI-01', 'DEMO-ENG-01', 'DEMO-SKL-AI-01', prevPeriod3, 2, 3, 'Initial prompt engineering baseline.', 'DEMO-ADMIN', -275),
    makeAssessment('DEMO-SA-P3-AI-02', 'DEMO-ENG-01', 'DEMO-SKL-AI-02', prevPeriod3, 1, 3, 'Started exploring hybrid retrieval concepts.', 'DEMO-ADMIN', -275),
    makeAssessment('DEMO-SA-P3-AI-03', 'DEMO-ENG-02', 'DEMO-SKL-AI-02', prevPeriod3, 1, 3, 'Introductory RAG reading and spike.', 'DEMO-ADMIN', -275),
    // Data Engineering
    makeAssessment('DEMO-SA-P3-DT-01', 'DEMO-ENG-03', 'DEMO-SKL-DATA-01', prevPeriod3, 2, 3, 'Baseline SQL tuning assessment.', 'DEMO-PMO', -276),
    makeAssessment('DEMO-SA-P3-DT-02', 'DEMO-ENG-01', 'DEMO-SKL-DATA-02', prevPeriod3, 2, 3, 'Maintained batch ETL scripts.', 'DEMO-PMO', -276),
    // Software Engineering
    makeAssessment('DEMO-SA-P3-SW-01', 'DEMO-ENG-02', 'DEMO-SKL-SWE-01', prevPeriod3, 2, 3, 'Built initial component library.', 'DEMO-ADMIN', -277),
    makeAssessment('DEMO-SA-P3-SW-02', 'DEMO-ENG-01', 'DEMO-SKL-SWE-03', prevPeriod3, 2, 3, 'Created baseline Docker build scripts.', 'DEMO-ADMIN', -277),
    // Solution Architecture
    makeAssessment('DEMO-SA-P3-AR-01', 'DEMO-ENG-01', 'DEMO-SKL-ARCH-01', prevPeriod3, 2, 3, 'Drafted initial cloud architecture notes.', 'DEMO-ADMIN', -278),
  ];

  const skillPeriodLocks: Prisma.SkillPeriodLockCreateManyInput[] = [
    {
      id: 'DEMO-LOCK-P3',
      year: prevPeriod3.year,
      quarter: prevPeriod3.quarter,
      isLocked: true,
      lockedAt: date(-260),
      lockedBy: 'DEMO-ADMIN',
      createdAt: date(-260),
      updatedAt: date(-260),
    },
    {
      id: 'DEMO-LOCK-P2',
      year: prevPeriod2.year,
      quarter: prevPeriod2.quarter,
      isLocked: true,
      lockedAt: date(-170),
      lockedBy: 'DEMO-ADMIN',
      createdAt: date(-170),
      updatedAt: date(-170),
    },
    {
      id: 'DEMO-LOCK-P1',
      year: prevPeriod1.year,
      quarter: prevPeriod1.quarter,
      isLocked: true,
      lockedAt: date(-80),
      lockedBy: 'DEMO-PMO',
      createdAt: date(-80),
      updatedAt: date(-80),
    },
    {
      id: 'DEMO-LOCK-CUR',
      year: currentPeriod.year,
      quarter: currentPeriod.quarter,
      isLocked: false,
      lockedAt: null,
      lockedBy: null,
      createdAt: date(-10),
      updatedAt: date(-10),
    },
  ];

  const skillAuditLogs: Prisma.SkillAuditLogCreateManyInput[] = [
    {
      id: 'DEMO-AUDIT-01',
      entityType: 'FRAMEWORK',
      entityId: 'DEMO-FW-V1',
      action: 'CREATE',
      year: null,
      quarter: null,
      afterData: { code: 'ENGINEERING', name: 'Lumina Engineering Capability Framework', version: '1.0', status: 'ACTIVE' },
      changedBy: 'DEMO-ADMIN',
      changedAt: date(-180),
    },
    {
      id: 'DEMO-AUDIT-02',
      entityType: 'SKILL',
      entityId: 'DEMO-SKL-AI-OLD',
      action: 'DEACTIVATE',
      year: null,
      quarter: null,
      beforeData: { code: 'SKL-AI-OLD', status: 'ACTIVE' },
      afterData: { code: 'SKL-AI-OLD', status: 'INACTIVE' },
      changedBy: 'DEMO-PMO',
      changedAt: date(-60),
    },
    {
      id: 'DEMO-AUDIT-03',
      entityType: 'PERIOD_LOCK',
      entityId: 'DEMO-LOCK-P1',
      action: 'LOCK',
      year: prevPeriod1.year,
      quarter: prevPeriod1.quarter,
      beforeData: { isLocked: false },
      afterData: { isLocked: true },
      changedBy: 'DEMO-PMO',
      changedAt: date(-80),
    },
    {
      id: 'DEMO-AUDIT-04',
      entityType: 'GROUP',
      entityId: 'DEMO-GRP-AI',
      action: 'UPDATE',
      year: null,
      quarter: null,
      beforeData: { targetLevel: 3 },
      afterData: { targetLevel: 4 },
      changedBy: 'DEMO-ADMIN',
      changedAt: date(-10),
    },
  ];

  const employeeCapabilityGroups: Prisma.EmployeeCapabilityGroupCreateManyInput[] = [
    // Data Engineering (includes DEMO-PM who has no assessments yet -> tests unassessed member row)
    { id: 'DEMO-ECG-01', employeeId: 'DEMO-ENG-03', groupId: 'DEMO-GRP-DATA', assignedBy: 'DEMO-ADMIN', assignedAt: date(-150) },
    { id: 'DEMO-ECG-02', employeeId: 'DEMO-ENG-01', groupId: 'DEMO-GRP-DATA', assignedBy: 'DEMO-ADMIN', assignedAt: date(-150) },
    { id: 'DEMO-ECG-03', employeeId: 'DEMO-ENG-02', groupId: 'DEMO-GRP-DATA', assignedBy: 'DEMO-ADMIN', assignedAt: date(-140) },
    { id: 'DEMO-ECG-04', employeeId: 'DEMO-EMPLOYEE', groupId: 'DEMO-GRP-DATA', assignedBy: 'DEMO-PMO', assignedAt: date(-120) },
    { id: 'DEMO-ECG-05', employeeId: 'DEMO-PM', groupId: 'DEMO-GRP-DATA', assignedBy: 'DEMO-PMO', assignedAt: date(-30) },
    // Agentic AI & FDE
    { id: 'DEMO-ECG-06', employeeId: 'DEMO-ENG-01', groupId: 'DEMO-GRP-AI', assignedBy: 'DEMO-ADMIN', assignedAt: date(-150) },
    { id: 'DEMO-ECG-07', employeeId: 'DEMO-ENG-02', groupId: 'DEMO-GRP-AI', assignedBy: 'DEMO-ADMIN', assignedAt: date(-140) },
    { id: 'DEMO-ECG-08', employeeId: 'DEMO-ENG-03', groupId: 'DEMO-GRP-AI', assignedBy: 'DEMO-ADMIN', assignedAt: date(-130) },
    { id: 'DEMO-ECG-09', employeeId: 'DEMO-EMPLOYEE', groupId: 'DEMO-GRP-AI', assignedBy: 'DEMO-PMO', assignedAt: date(-100) },
    // Software Engineering (includes DEMO-ENG-03 who has no SWE assessments yet)
    { id: 'DEMO-ECG-10', employeeId: 'DEMO-ENG-02', groupId: 'DEMO-GRP-SWE', assignedBy: 'DEMO-ADMIN', assignedAt: date(-150) },
    { id: 'DEMO-ECG-11', employeeId: 'DEMO-ENG-01', groupId: 'DEMO-GRP-SWE', assignedBy: 'DEMO-ADMIN', assignedAt: date(-150) },
    { id: 'DEMO-ECG-12', employeeId: 'DEMO-EMPLOYEE', groupId: 'DEMO-GRP-SWE', assignedBy: 'DEMO-PMO', assignedAt: date(-120) },
    { id: 'DEMO-ECG-13', employeeId: 'DEMO-ENG-03', groupId: 'DEMO-GRP-SWE', assignedBy: 'DEMO-PMO', assignedAt: date(-20) },
    // Solution Architecture
    { id: 'DEMO-ECG-14', employeeId: 'DEMO-ENG-01', groupId: 'DEMO-GRP-ARCH', assignedBy: 'DEMO-ADMIN', assignedAt: date(-150) },
    { id: 'DEMO-ECG-15', employeeId: 'DEMO-ENG-02', groupId: 'DEMO-GRP-ARCH', assignedBy: 'DEMO-ADMIN', assignedAt: date(-140) },
    { id: 'DEMO-ECG-16', employeeId: 'DEMO-ENG-03', groupId: 'DEMO-GRP-ARCH', assignedBy: 'DEMO-ADMIN', assignedAt: date(-130) },
    // MVP Delivery (0 assessments -> both assigned members appear with '-' in matrix)
    { id: 'DEMO-ECG-17', employeeId: 'DEMO-ENG-02', groupId: 'DEMO-GRP-MVP', assignedBy: 'DEMO-PMO', assignedAt: date(-25) },
    { id: 'DEMO-ECG-18', employeeId: 'DEMO-EMPLOYEE', groupId: 'DEMO-GRP-MVP', assignedBy: 'DEMO-PMO', assignedAt: date(-25) },
  ];

  return {
    periods: { currentPeriod, prevPeriod1, prevPeriod2 },
    extraEmployees,
    frameworks,
    capabilityGroups,
    employeeCapabilityGroups,
    skills,
    skillAssessments,
    skillPeriodLocks,
    skillAuditLogs,
  };
}
