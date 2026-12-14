/**
 * Hand-authored OpenAPI 3.0 spec covering all API endpoints.
 * Spec: lumina-plan.md task #33
 *
 * NOTE: Consider migrating to `@asteasolutions/zod-to-openapi` later
 * to auto-derive from Zod schemas in `api/src/schemas/`.
 */
export const openApiDocument = {
  openapi: '3.0.3',
  info: {
    title: 'Lumina API',
    version: '1.5.0',
    description:
      'PMO platform managing Projects, Allocations, RAID, PnL, Weekly Reports, CRM pipeline.\n\n' +
      'Auth: HttpOnly cookie session (Google OAuth login). All endpoints except `/api/health` require authentication.',
  },
  servers: [
    { url: 'http://localhost:4000', description: 'Local development' },
    { url: 'http://localhost:8089', description: 'Local demo' },
  ],
  tags: [
    { name: 'Health', description: 'Service health' },
    { name: 'Auth', description: 'Authentication & session' },
    { name: 'Projects', description: 'Project CRUD' },
    { name: 'Allocations', description: 'Resource allocations & claims' },
    { name: 'RAID', description: 'Risks, Assumptions, Issues, Dependencies' },
    { name: 'Actions', description: 'Action items' },
    { name: 'Milestones', description: 'Project milestones' },
    { name: 'Finance', description: 'Contracts, payments, budgets, expenses, PnL' },
    { name: 'Logwork', description: 'Daily effort logging' },
    { name: 'RBAC', description: 'Role-based access control' },
    { name: 'Settings', description: 'App settings' },
    { name: 'Notifications', description: 'User notifications' },
    { name: 'Sync', description: 'Google Sheets synchronization' },
    { name: 'Cron', description: 'Scheduled job triggers' },
    { name: 'Employees', description: 'Employee directory' },
    { name: 'CRM', description: 'CRM pipeline' },
    { name: 'Dashboard', description: 'Dashboard metrics' },
  ],
  components: {
    securitySchemes: {
      sessionCookie: {
        type: 'apiKey',
        in: 'cookie',
        name: 'lumina_session',
      },
    },
    schemas: {
      ErrorResponse: {
        type: 'object',
        required: ['error'],
        properties: {
          error: {
            type: 'object',
            required: ['code', 'message'],
            properties: {
              code: { type: 'string', example: 'VALIDATION_ERROR' },
              message: { type: 'string' },
              details: {},
            },
          },
        },
      },
      Pagination: {
        type: 'object',
        properties: {
          data: { type: 'array', items: {} },
          total: { type: 'integer' },
          page: { type: 'integer' },
          pageSize: { type: 'integer' },
          totalPages: { type: 'integer' },
        },
      },
      Project: {
        type: 'object',
        properties: {
          id: { type: 'string', maxLength: 20 },
          name: { type: 'string', maxLength: 255 },
          status: { type: 'string', nullable: true },
          type: { type: 'string', nullable: true },
          clientId: { type: 'string', nullable: true },
          squadId: { type: 'string', nullable: true },
          pmId: { type: 'string', nullable: true },
          amId: { type: 'string', nullable: true },
          dmId: { type: 'string', nullable: true },
          startDate: { type: 'string', format: 'date-time', nullable: true },
          endDate: { type: 'string', format: 'date-time', nullable: true },
        },
      },
      CreateProjectInput: {
        type: 'object',
        required: ['id', 'name'],
        properties: {
          id: { type: 'string', maxLength: 20 },
          name: { type: 'string', maxLength: 255 },
          clientId: { type: 'string', nullable: true },
          squadId: { type: 'string', nullable: true },
          pmId: { type: 'string', nullable: true },
          amId: { type: 'string', nullable: true },
          dmId: { type: 'string', nullable: true },
          status: { type: 'string', nullable: true },
          startDate: { type: 'string', format: 'date', nullable: true },
          endDate: { type: 'string', format: 'date', nullable: true },
        },
      },
      WeeklyReportSubmitInput: {
        type: 'object',
        required: ['emailSubject'],
        properties: {
          emailSubject: { type: 'string' },
          note: { type: 'string', nullable: true },
        },
      },
      Allocation: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          projectId: { type: 'string' },
          employeeId: { type: 'string' },
          startDate: { type: 'string', format: 'date-time', nullable: true },
          endDate: { type: 'string', format: 'date-time', nullable: true },
          planMd: { type: 'number', nullable: true },
          spentMd: { type: 'number', nullable: true },
          role: { type: 'string', nullable: true },
        },
      },
      CreateAllocationInput: {
        type: 'object',
        required: ['employeeId', 'projectId'],
        properties: {
          employeeId: { type: 'string', maxLength: 20 },
          projectId: { type: 'string', maxLength: 20 },
          startDate: { type: 'string', format: 'date', nullable: true },
          endDate: { type: 'string', format: 'date', nullable: true },
          planMd: { type: 'number', nullable: true },
          spentMd: { type: 'number', nullable: true },
          role: { type: 'string', nullable: true },
        },
      },
      UpdateAllocationInput: {
        type: 'object',
        properties: {
          startDate: { type: 'string', format: 'date', nullable: true },
          endDate: { type: 'string', format: 'date', nullable: true },
          planMd: { type: 'number', nullable: true },
          spentMd: { type: 'number', nullable: true },
          role: { type: 'string', nullable: true },
          workload: { type: 'number', nullable: true },
          bookingStatus: { type: 'string', nullable: true },
          note: { type: 'string', nullable: true },
        },
      },
      CreateClaimInput: {
        type: 'object',
        additionalProperties: false,
        required: ['employeeId', 'assignedReviewerId'],
        properties: {
          employeeId: { type: 'string' },
          projectId: { type: 'string', nullable: true },
          assignedReviewerId: { type: 'string', description: 'Required active Admin/PMO; requester comes from the session.' },
          planStart: { type: 'string', format: 'date-time', nullable: true },
          planEnd: { type: 'string', format: 'date-time', nullable: true },
          claimStart: { type: 'string', format: 'date-time', nullable: true },
          claimEnd: { type: 'string', format: 'date-time', nullable: true },
          planWorkload: { type: 'number', minimum: 0, maximum: 100, multipleOf: 0.01, nullable: true },
          claimWorkload: { type: 'number', minimum: 0, maximum: 100, multipleOf: 0.01, nullable: true, description: 'Raw percent: 0.5 is 0.5%, 1 is 1%.' },
          startDate: { type: 'string', nullable: true, deprecated: true, description: 'Alias of claimStart; conflicting values return 400.' },
          endDate: { type: 'string', nullable: true, deprecated: true, description: 'Alias of claimEnd; conflicting values return 400.' },
          requestMd: { type: 'number', nullable: true, deprecated: true, description: 'Raw percentage alias of claimWorkload; no MD conversion.' },
          role: { type: 'string', nullable: true },
          note: { type: 'string', nullable: true },
        },
      },
      ReviewClaimInput: {
        type: 'object',
        required: ['status'],
        properties: {
          status: { type: 'string', enum: ['Approved', 'Rejected', 'APPROVED', 'REJECTED'], description: 'Case-insensitive decision. Pending/reopen is unsupported (400).' },
          approvalNote: { type: 'string', nullable: true },
        },
      },
      RaidItem: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          projectId: { type: 'string' },
          raidType: { type: 'string', enum: ['Risk', 'Assumption', 'Issue', 'Dependency'] },
          description: { type: 'string' },
          impact: { type: 'string', enum: ['Low', 'Medium', 'High', 'Critical'], nullable: true },
          status: { type: 'string', enum: ['OPEN', 'IN_PROGRESS', 'CLOSED', 'MITIGATED', 'ACCEPTED'], nullable: true },
          ownerId: { type: 'string', nullable: true },
        },
      },
      CreateRaidInput: {
        type: 'object',
        required: ['projectId', 'raidType', 'description'],
        properties: {
          projectId: { type: 'string', maxLength: 20 },
          raidType: { type: 'string', enum: ['Risk', 'Assumption', 'Issue', 'Dependency'] },
          description: { type: 'string', maxLength: 2000 },
          impact: { type: 'string', enum: ['Low', 'Medium', 'High', 'Critical'], nullable: true },
          status: { type: 'string', enum: ['OPEN', 'IN_PROGRESS', 'CLOSED', 'MITIGATED', 'ACCEPTED'], nullable: true },
          ownerId: { type: 'string', nullable: true },
          mitigation: { type: 'string', maxLength: 2000, nullable: true },
          category: { type: 'string', maxLength: 100, nullable: true },
        },
      },
      UpdateRaidInput: {
        type: 'object',
        properties: {
          description: { type: 'string', maxLength: 2000, nullable: true },
          raidType: { type: 'string', enum: ['Risk', 'Assumption', 'Issue', 'Dependency'], nullable: true },
          impact: { type: 'string', enum: ['Low', 'Medium', 'High', 'Critical'], nullable: true },
          status: { type: 'string', enum: ['OPEN', 'IN_PROGRESS', 'CLOSED', 'MITIGATED', 'ACCEPTED'], nullable: true },
          ownerId: { type: 'string', nullable: true },
          mitigation: { type: 'string', maxLength: 2000, nullable: true },
          category: { type: 'string', maxLength: 100, nullable: true },
        },
      },
      Action: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          projectId: { type: 'string' },
          description: { type: 'string' },
          ownerId: { type: 'string', nullable: true },
          status: { type: 'string', nullable: true },
          dueDate: { type: 'string', format: 'date-time', nullable: true },
        },
      },
      CreateActionInput: {
        type: 'object',
        required: ['projectId', 'description'],
        properties: {
          projectId: { type: 'string' },
          description: { type: 'string' },
          ownerId: { type: 'string', nullable: true },
          priority: { type: 'string', nullable: true },
          dueDate: { type: 'string', format: 'date', nullable: true },
        },
      },
      UpdateActionInput: {
        type: 'object',
        properties: {
          description: { type: 'string', nullable: true },
          ownerId: { type: 'string', nullable: true },
          status: { type: 'string', nullable: true },
          priority: { type: 'string', nullable: true },
          dueDate: { type: 'string', format: 'date', nullable: true },
        },
      },
      Milestone: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          projectId: { type: 'string' },
          name: { type: 'string' },
          targetDate: { type: 'string', format: 'date-time', nullable: true },
          status: { type: 'string', nullable: true },
        },
      },
      CreateMilestoneInput: {
        type: 'object',
        required: ['projectId', 'name'],
        properties: {
          projectId: { type: 'string' },
          name: { type: 'string' },
          targetDate: { type: 'string', format: 'date', nullable: true },
          status: { type: 'string', nullable: true },
        },
      },
      UpdateMilestoneInput: {
        type: 'object',
        properties: {
          name: { type: 'string', nullable: true },
          targetDate: { type: 'string', format: 'date', nullable: true },
          status: { type: 'string', nullable: true },
        },
      },
      Logwork: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          employeeId: { type: 'string' },
          projectId: { type: 'string' },
          date: { type: 'string', format: 'date-time' },
          effort: { type: 'number' },
          note: { type: 'string', nullable: true },
          seniority: { type: 'number', nullable: true },
          srMd: { type: 'number', nullable: true },
        },
      },
      CreateLogworkInput: {
        type: 'object',
        required: ['employeeId', 'projectId', 'date', 'effort'],
        properties: {
          employeeId: { type: 'string', maxLength: 20 },
          projectId: { type: 'string', maxLength: 20 },
          date: { type: 'string', format: 'date' },
          effort: { type: 'number', minimum: 0, maximum: 2 },
          note: { type: 'string', maxLength: 500, nullable: true },
          seniority: { type: 'number', nullable: true },
        },
      },
      UpdateLogworkInput: {
        type: 'object',
        properties: {
          employeeId: { type: 'string', maxLength: 20, nullable: true },
          projectId: { type: 'string', maxLength: 20, nullable: true },
          date: { type: 'string', format: 'date', nullable: true },
          effort: { type: 'number', minimum: 0, nullable: true },
          note: { type: 'string', maxLength: 500, nullable: true },
          seniority: { type: 'number', nullable: true },
        },
      },
      SetRoleInput: {
        type: 'object',
        required: ['role'],
        properties: {
          role: { type: 'string' },
        },
      },
      ProjectWritebackModeInput: {
        type: 'object',
        required: ['mode'],
        properties: {
          mode: { type: 'string', enum: ['manual', 'auto'] },
        },
      },
      WeeklyReportRecipientInput: {
        type: 'object',
        required: ['email'],
        properties: {
          email: { type: 'string', format: 'email' },
        },
      },
      SubmitBudgetInput: {
        type: 'object',
        required: ['projectId', 'requestToId'],
        properties: {
          projectId: { type: 'string' },
          requestToId: { type: 'string' },
          allocMd: { type: 'number', nullable: true },
          note: { type: 'string', nullable: true },
        },
      },
      ApproveBudgetInput: {
        type: 'object',
        properties: {
          note: { type: 'string', nullable: true },
        },
      },
      TriggerSummaryInput: {
        type: 'object',
        required: ['targetEmail'],
        properties: {
          targetEmail: { type: 'string', format: 'email' },
        },
      },
      SyncSheetInput: {
        type: 'object',
        required: ['sheetId'],
        properties: {
          sheetId: { type: 'string' },
          dryRun: { type: 'boolean', nullable: true },
          force: { type: 'boolean', nullable: true },
        },
      },
      MyAllocationsResponse: {
        type: 'object',
        properties: {
          employee: { type: 'object' },
          summary: { type: 'object' },
          activeAllocations: { type: 'array', items: {} },
          pastAllocations: { type: 'array', items: {} },
          pendingRequests: { type: 'array', items: {} },
          claims: { type: 'array', items: {} },
          fetchedAt: { type: 'string', format: 'date-time' },
          allocClaimTotal: { type: 'integer' },
        },
      },
    },
  },
  security: [{ sessionCookie: [] }],
  paths: {
    '/api/health': {
      get: {
        tags: ['Health'],
        summary: 'Service health',
        security: [],
        responses: { '200': { description: 'OK' } },
      },
    },
    '/api/openapi.json': {
      get: {
        tags: ['Health'],
        summary: 'OpenAPI spec',
        security: [],
        responses: { '200': { description: 'OpenAPI document' } },
      },
    },
    '/api/auth/google': {
      post: {
        tags: ['Auth'],
        summary: 'Exchange Google ID token for session cookie',
        security: [],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { type: 'object', required: ['token'], properties: { token: { type: 'string' } } },
            },
          },
        },
        responses: {
          '200': { description: 'Login successful, sets `lumina_session` cookie' },
          '401': { description: 'Invalid token', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } },
          '403': { description: 'Email domain not allowed', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } },
        },
      },
    },
    '/api/auth/me': {
      get: { tags: ['Auth'], summary: 'Current session info', responses: { '200': { description: 'OK' }, '401': { description: 'No session' } } },
    },
    '/api/auth/logout': {
      post: { tags: ['Auth'], summary: 'Clear session cookie', responses: { '200': { description: 'OK' } } },
    },
    '/api/projects': {
      get: {
        tags: ['Projects'],
        summary: 'List projects',
        parameters: [
          { name: 'page', in: 'query', required: false, schema: { type: 'integer', minimum: 1 } },
          { name: 'pageSize', in: 'query', required: false, schema: { type: 'integer', minimum: 1, maximum: 500 } },
        ],
        responses: { '200': { description: 'Array of projects OR paginated wrapper' } },
      },
      post: {
        tags: ['Projects'],
        summary: 'Create project',
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/CreateProjectInput' } } },
        },
        responses: { '201': { description: 'Created' } },
      },
    },
    '/api/projects/{id}': {
      get: {
        tags: ['Projects'], summary: 'Project detail',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'OK' }, '404': { description: 'Not found' } },
      },
      patch: {
        tags: ['Projects'], summary: 'Update project',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object' } } } },
        responses: { '200': { description: 'Updated' } },
      },
    },
    '/api/projects/{id}/weekly-reports/send': {
      post: {
        tags: ['Projects'], summary: 'Send weekly report via email',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/WeeklyReportSubmitInput' } } } },
        responses: { '200': { description: 'Sent' } },
      },
    },
    '/api/allocations': {
      get: {
        tags: ['Allocations'], summary: 'List allocations',
        parameters: [
          { name: 'page', in: 'query', required: false, schema: { type: 'integer', minimum: 1 } },
          { name: 'pageSize', in: 'query', required: false, schema: { type: 'integer', minimum: 1, maximum: 500 } },
        ],
        responses: { '200': { description: 'OK' } },
      },
      post: {
        tags: ['Allocations'], summary: 'Create allocation',
        requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/CreateAllocationInput' } } } },
        responses: { '201': { description: 'Created' } },
      },
    },
    '/api/allocations/{id}': {
      patch: {
        tags: ['Allocations'], summary: 'Update allocation',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/UpdateAllocationInput' } } } },
        responses: { '200': { description: 'Updated' } },
      },
      delete: {
        tags: ['Allocations'], summary: 'Delete allocation',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Deleted' } },
      },
    },
    '/api/allocations/claims': {
      get: {
        tags: ['Allocations'], summary: 'List allocation claims (Admin/PMO/PM; PM project scope plus own Lumina bench)',
        parameters: [
          { name: 'page', in: 'query', required: false, schema: { type: 'integer', minimum: 1 } },
          { name: 'pageSize', in: 'query', required: false, schema: { type: 'integer', minimum: 1, maximum: 500 } },
        ],
        responses: { '200': { description: 'OK' } },
      },
      post: {
        tags: ['Allocations'], summary: 'Submit a claim (PM/Admin)',
        requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/CreateClaimInput' } } } },
        responses: { '201': { description: 'Created. Source LUMINA and session requester; inbox/push queued atomically. Legacy PMO group email is best-effort, not guaranteed delivered.' } },
      },
    },
    '/api/allocations/claims/{id}': {
      patch: {
        tags: ['Allocations'], summary: 'Approve or reject a claim (Admin/PMO)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/ReviewClaimInput' } } } },
        responses: { '200': { description: 'Reviewed, or unchanged matching decision replay. Includes source, requester/reviewer IDs and reviewedAt.' }, '400': { description: 'Invalid decision; reopen unsupported' }, '409': { description: 'Opposite, invalid or concurrent decision conflict' } },
      },
    },
    '/api/raid': {
      get: { tags: ['RAID'], summary: 'List RAID items', responses: { '200': { description: 'OK' } } },
      post: {
        tags: ['RAID'], summary: 'Create RAID item',
        requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/CreateRaidInput' } } } },
        responses: { '201': { description: 'Created' } },
      },
    },
    '/api/raid/{id}': {
      patch: {
        tags: ['RAID'], summary: 'Update RAID item',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/UpdateRaidInput' } } } },
        responses: { '200': { description: 'Updated' } },
      },
      delete: {
        tags: ['RAID'], summary: 'Delete RAID item',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Deleted' } },
      },
    },
    '/api/actions': {
      get: { tags: ['Actions'], summary: 'List action items', responses: { '200': { description: 'OK' } } },
      post: {
        tags: ['Actions'], summary: 'Create action item',
        requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/CreateActionInput' } } } },
        responses: { '201': { description: 'Created' } },
      },
    },
    '/api/actions/{id}': {
      patch: {
        tags: ['Actions'], summary: 'Update action item',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/UpdateActionInput' } } } },
        responses: { '200': { description: 'Updated' } },
      },
      delete: {
        tags: ['Actions'], summary: 'Delete action item',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Deleted' } },
      },
    },
    '/api/milestones': {
      get: { tags: ['Milestones'], summary: 'List milestones', responses: { '200': { description: 'OK' } } },
      post: {
        tags: ['Milestones'], summary: 'Create milestone',
        requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/CreateMilestoneInput' } } } },
        responses: { '201': { description: 'Created' } },
      },
    },
    '/api/milestones/{id}': {
      patch: {
        tags: ['Milestones'], summary: 'Update milestone',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/UpdateMilestoneInput' } } } },
        responses: { '200': { description: 'Updated' } },
      },
      delete: {
        tags: ['Milestones'], summary: 'Delete milestone',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Deleted' } },
      },
    },
    '/api/logwork': {
      get: {
        tags: ['Logwork'], summary: 'List logwork entries',
        parameters: [
          { name: 'employeeId', in: 'query', required: false, schema: { type: 'string' } },
          { name: 'projectId', in: 'query', required: false, schema: { type: 'string' } },
          { name: 'dateFrom', in: 'query', required: false, schema: { type: 'string', format: 'date' } },
          { name: 'dateTo', in: 'query', required: false, schema: { type: 'string', format: 'date' } },
          { name: 'page', in: 'query', required: false, schema: { type: 'integer', minimum: 1 } },
          { name: 'pageSize', in: 'query', required: false, schema: { type: 'integer', minimum: 1, maximum: 500 } },
        ],
        responses: { '200': { description: 'OK' } },
      },
      post: {
        tags: ['Logwork'], summary: 'Create logwork entry',
        requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/CreateLogworkInput' } } } },
        responses: { '201': { description: 'Created' } },
      },
    },
    '/api/logwork/{id}': {
      patch: {
        tags: ['Logwork'], summary: 'Update logwork',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/UpdateLogworkInput' } } } },
        responses: { '200': { description: 'OK' } },
      },
      delete: {
        tags: ['Logwork'], summary: 'Delete logwork',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '204': { description: 'Deleted' } },
      },
    },
    '/api/rbac/roles': {
      get: { tags: ['RBAC'], summary: 'List employee roles', responses: { '200': { description: 'OK' } } },
    },
    '/api/rbac/roles/{employeeId}': {
      patch: {
        tags: ['RBAC'], summary: 'Set employee role',
        parameters: [{ name: 'employeeId', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/SetRoleInput' } } } },
        responses: { '200': { description: 'Updated' } },
      },
    },
    '/api/rbac/permissions': {
      get: { tags: ['RBAC'], summary: 'List RBAC permissions', responses: { '200': { description: 'OK' } } },
    },
    '/api/settings/project-writeback-mode': {
      get: { tags: ['Settings'], summary: 'Get writeback mode', responses: { '200': { description: 'OK' } } },
      patch: {
        tags: ['Settings'], summary: 'Set writeback mode',
        requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/ProjectWritebackModeInput' } } } },
        responses: { '200': { description: 'Updated' } },
      },
    },
    '/api/settings/weekly-report-recipient': {
      get: { tags: ['Settings'], summary: 'Get weekly report recipient', responses: { '200': { description: 'OK' } } },
      patch: {
        tags: ['Settings'], summary: 'Set weekly report recipient',
        requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/WeeklyReportRecipientInput' } } } },
        responses: { '200': { description: 'Updated' } },
      },
    },
    '/api/notifications': {
      get: { tags: ['Notifications'], summary: 'List the personal inbox', parameters: [{ in: 'query', name: 'page', schema: { type: 'integer', minimum: 1 } }, { in: 'query', name: 'pageSize', schema: { type: 'integer', minimum: 1, maximum: 100 } }], responses: { '200': { description: 'Personal items, total, unreadCount, page and pageSize' } } },
    },
    '/api/notifications/read': {
      post: { tags: ['Notifications'], summary: 'Mark owned notifications read', requestBody: { required: true, content: { 'application/json': { schema: { oneOf: [{ type: 'object', required: ['all'], properties: { all: { type: 'boolean', enum: [true] } }, additionalProperties: false }, { type: 'object', required: ['ids'], properties: { ids: { type: 'array', minItems: 1, maxItems: 100, items: { type: 'string' } } }, additionalProperties: false }] } } } }, responses: { '200': { description: 'Number of updated notifications' } } },
    },
    '/api/notifications/alerts': {
      get: { tags: ['Notifications'], summary: 'Operational alerts for Admin, PMO and scoped PMs', responses: { '200': { description: 'Active alerts, separate from unread inbox' } } },
    },
    '/api/push/config': {
      get: { tags: ['Notifications'], summary: 'Push availability and public VAPID key', responses: { '200': { description: 'enabled and publicKey (null when disabled)' } } },
    },
    '/api/push/subscriptions': {
      post: { tags: ['Notifications'], summary: 'Bind a browser subscription to the current user', requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['subscription'], properties: { subscription: { type: 'object', required: ['endpoint', 'keys'], properties: { endpoint: { type: 'string', format: 'uri' }, keys: { type: 'object', required: ['p256dh', 'auth'], properties: { p256dh: { type: 'string' }, auth: { type: 'string' } } } } } } } } } }, responses: { '200': { description: 'Subscription bound' }, '503': { description: 'Push is disabled' } } },
      delete: { tags: ['Notifications'], summary: 'Disable an owned browser subscription', requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['endpoint'], properties: { endpoint: { type: 'string', format: 'uri' } } } } } }, responses: { '200': { description: 'Subscription disabled' } } },
    },
    '/api/push/test': {
      post: { tags: ['Notifications'], summary: 'Queue an inbox and push test for the current user (5 per 10 minutes)', requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', additionalProperties: false } } } }, responses: { '202': { description: 'Test queued' }, '409': { description: 'No registered device' }, '503': { description: 'Push is disabled' } } },
    },
    '/api/sync': {
      post: {
        tags: ['Sync'], summary: 'Trigger full sync from Google Sheets',
        requestBody: {
          content: { 'application/json': { schema: { type: 'object', properties: { dryRun: { type: 'boolean' }, force: { type: 'boolean' } } } } },
        },
        responses: { '200': { description: 'Sync summary' } },
      },
    },
    '/api/sync/sheet': {
      post: {
        tags: ['Sync'], summary: 'Sync specific sheet',
        requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/SyncSheetInput' } } } },
        responses: { '200': { description: 'OK' } },
      },
    },
    '/api/sync/mappings': {
      get: { tags: ['Sync'], summary: 'List available sheet mappings', responses: { '200': { description: 'OK' } } },
    },
    '/api/cron/weekly-summary': {
      post: {
        tags: ['Cron'], summary: 'Trigger weekly summary (scheduled)',
        security: [],
        requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/TriggerSummaryInput' } } } },
        responses: { '200': { description: 'OK' } },
      },
    },
    '/api/cron/monthly-summary': {
      post: {
        tags: ['Cron'], summary: 'Trigger monthly summary (scheduled)',
        security: [],
        requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/TriggerSummaryInput' } } } },
        responses: { '200': { description: 'OK' } },
      },
    },
    '/api/contracts': {
      get: {
        tags: ['Finance'], summary: 'List contracts',
        parameters: [
          { name: 'page', in: 'query', required: false, schema: { type: 'integer', minimum: 1 } },
          { name: 'pageSize', in: 'query', required: false, schema: { type: 'integer', minimum: 1, maximum: 500 } },
        ],
        responses: { '200': { description: 'OK' } },
      },
    },
    '/api/payments': {
      get: {
        tags: ['Finance'], summary: 'List payments',
        parameters: [
          { name: 'page', in: 'query', required: false, schema: { type: 'integer', minimum: 1 } },
          { name: 'pageSize', in: 'query', required: false, schema: { type: 'integer', minimum: 1, maximum: 500 } },
        ],
        responses: { '200': { description: 'OK' } },
      },
    },
    '/api/budgets': {
      get: {
        tags: ['Finance'], summary: 'List budgets',
        parameters: [
          { name: 'page', in: 'query', required: false, schema: { type: 'integer', minimum: 1 } },
          { name: 'pageSize', in: 'query', required: false, schema: { type: 'integer', minimum: 1, maximum: 500 } },
        ],
        responses: { '200': { description: 'OK' } },
      },
    },
    '/api/expenses': {
      get: {
        tags: ['Finance'], summary: 'List expenses',
        parameters: [
          { name: 'page', in: 'query', required: false, schema: { type: 'integer', minimum: 1 } },
          { name: 'pageSize', in: 'query', required: false, schema: { type: 'integer', minimum: 1, maximum: 500 } },
        ],
        responses: { '200': { description: 'OK' } },
      },
    },
    '/api/pnl': {
      get: {
        tags: ['Finance'], summary: 'List PnL reports',
        parameters: [
          { name: 'page', in: 'query', required: false, schema: { type: 'integer', minimum: 1 } },
          { name: 'pageSize', in: 'query', required: false, schema: { type: 'integer', minimum: 1, maximum: 500 } },
        ],
        responses: { '200': { description: 'OK' } },
      },
    },
    '/api/weekly-reports': {
      get: {
        tags: ['Finance'], summary: 'List weekly reports',
        parameters: [
          { name: 'page', in: 'query', required: false, schema: { type: 'integer', minimum: 1 } },
          { name: 'pageSize', in: 'query', required: false, schema: { type: 'integer', minimum: 1, maximum: 500 } },
        ],
        responses: { '200': { description: 'OK' } },
      },
    },
    '/api/budgets/submit': {
      post: {
        tags: ['Finance'], summary: 'Submit budget request',
        description: 'Admin/PMO or an owning PM submits to an active Admin/PMO approver. Budget, inbox and delivery requests commit together. No request-level submit idempotency is provided.',
        requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/SubmitBudgetInput' } } } },
        responses: {
          '201': { description: 'Budget created; inbox and email/push delivery requests queued, not necessarily delivered' },
          '400': { description: 'Invalid input or unavailable approver role/employment status' },
          '403': { description: 'Role or project scope denied' },
          '404': { description: 'Project or approver not found' },
        },
      },
    },
    '/api/budgets/{id}/approve': {
      post: {
        tags: ['Finance'], summary: 'Approve budget',
        description: 'Admin/PMO decides a pending budget. Matching decision replay preserves the original note, reviewer and date without another notification.',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: { content: { 'application/json': { schema: { $ref: '#/components/schemas/ApproveBudgetInput' } } } },
        responses: {
          '200': { description: 'Approved with eligible recipient notifications queued, or unchanged matching replay' },
          '403': { description: 'Admin/PMO role required' },
          '404': { description: 'Budget not found' },
          '409': { description: 'Budget already reviewed differently or not pending; conflict leaves state unchanged' },
        },
      },
    },
    '/api/budgets/{id}/reject': {
      post: {
        tags: ['Finance'], summary: 'Reject budget',
        description: 'Admin/PMO decides a pending budget. Matching decision replay preserves the original note, reviewer and date without another notification.',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: { content: { 'application/json': { schema: { $ref: '#/components/schemas/ApproveBudgetInput' } } } },
        responses: {
          '200': { description: 'Rejected with eligible recipient notifications queued, or unchanged matching replay' },
          '403': { description: 'Admin/PMO role required' },
          '404': { description: 'Budget not found' },
          '409': { description: 'Budget already reviewed differently or not pending; conflict leaves state unchanged' },
        },
      },
    },
    '/api/availability': {
      get: { tags: ['Allocations'], summary: 'Resource availability', responses: { '200': { description: 'OK' } } },
    },
    '/api/my-allocations': {
      get: {
        tags: ['Allocations'], summary: 'My allocations (for Portal users)',
        parameters: [
          { name: 'page', in: 'query', required: false, schema: { type: 'integer', minimum: 1 } },
          { name: 'pageSize', in: 'query', required: false, schema: { type: 'integer', minimum: 1, maximum: 500 } },
        ],
        responses: { '200': { description: 'OK', content: { 'application/json': { schema: { $ref: '#/components/schemas/MyAllocationsResponse' } } } } },
      },
    },
    '/api/project-health': {
      get: { tags: ['Dashboard'], summary: 'Project health overview', responses: { '200': { description: 'OK' } } },
    },
    '/api/dashboard/metrics': {
      get: { tags: ['Dashboard'], summary: 'Dashboard metrics', responses: { '200': { description: 'OK' } } },
    },
    '/api/employees': {
      get: {
        tags: ['Employees'], summary: 'List employees',
        parameters: [
          { name: 'page', in: 'query', required: false, schema: { type: 'integer', minimum: 1 } },
          { name: 'pageSize', in: 'query', required: false, schema: { type: 'integer', minimum: 1, maximum: 500 } },
        ],
        responses: { '200': { description: 'OK' } },
      },
    },
    '/api/clients': {
      get: { tags: ['Projects'], summary: 'List clients', responses: { '200': { description: 'OK' } } },
    },
    '/api/squads': {
      get: { tags: ['Projects'], summary: 'List squads', responses: { '200': { description: 'OK' } } },
    },
    '/api/crm/opportunities': {
      get: { tags: ['CRM'], summary: 'List CRM opportunities', responses: { '200': { description: 'OK' } } },
    },
  },
} as const;
