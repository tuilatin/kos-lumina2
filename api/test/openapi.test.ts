/**
 * OpenAPI spec sanity tests.
 *
 * Verifies the spec document is well-formed and all expected endpoint
 * paths are registered. When new routes are added, this test reminds
 * you to add them to openapi.ts too.
 */

import { openApiDocument } from '../src/openapi';

it('documents queued Budget delivery and decision replay/conflicts', () => {
  const submit = openApiDocument.paths['/api/budgets/submit'].post;
  expect(submit.responses['201'].description).toMatch(/queued/i);
  for (const endpoint of ['/api/budgets/{id}/approve', '/api/budgets/{id}/reject'] as const) {
    const operation = openApiDocument.paths[endpoint].post as any;
    expect(operation.responses['200'].description).toMatch(/replay/i);
    expect(operation.responses['409'].description).toMatch(/conflict|reviewed/i);
  }
});

// Every route file name maps to a base path + one or more HTTP methods.
// This is the inventory of all route handlers found by grep.
// Update this list when adding new route files.
const EXPECTED_PATHS: Record<string, string[]> = {
  '/api/health':                    ['get'],
  '/api/openapi.json':              ['get'],
  '/api/auth/google':               ['post'],
  '/api/auth/me':                   ['get'],
  '/api/auth/logout':               ['post'],
  '/api/projects':                  ['get', 'post'],
  '/api/projects/{id}':             ['get', 'patch'],
  '/api/projects/{id}/weekly-reports/send': ['post'],
  '/api/allocations':               ['get', 'post'],
  '/api/allocations/{id}':          ['patch', 'delete'],
  '/api/allocations/claims':        ['get', 'post'],
  '/api/allocations/claims/{id}':   ['patch'],
  '/api/raid':                      ['get', 'post'],
  '/api/raid/{id}':                 ['patch', 'delete'],
  '/api/actions':                   ['get', 'post'],
  '/api/actions/{id}':              ['patch', 'delete'],
  '/api/milestones':                ['get', 'post'],
  '/api/milestones/{id}':           ['patch', 'delete'],
  '/api/logwork':                   ['get', 'post'],
  '/api/logwork/{id}':              ['patch', 'delete'],
  '/api/rbac/roles':                ['get'],
  '/api/rbac/roles/{employeeId}':   ['patch'],
  '/api/rbac/permissions':          ['get'],
  '/api/settings/project-writeback-mode':  ['get', 'patch'],
  '/api/settings/weekly-report-recipient':  ['get', 'patch'],
  '/api/notifications':             ['get'],
  '/api/notifications/read':        ['post'],
  '/api/notifications/alerts':      ['get'],
  '/api/push/config':               ['get'],
  '/api/push/subscriptions':        ['post', 'delete'],
  '/api/push/test':                 ['post'],
  '/api/sync':                      ['post'],
  '/api/sync/sheet':                ['post'],
  '/api/sync/mappings':             ['get'],
  '/api/cron/weekly-summary':       ['post'],
  '/api/cron/monthly-summary':      ['post'],
  '/api/contracts':                 ['get'],
  '/api/payments':                  ['get'],
  '/api/budgets':                   ['get'],
  '/api/expenses':                  ['get'],
  '/api/pnl':                       ['get'],
  '/api/weekly-reports':            ['get'],
  '/api/budgets/submit':            ['post'],
  '/api/budgets/{id}/approve':      ['post'],
  '/api/budgets/{id}/reject':       ['post'],
  '/api/availability':              ['get'],
  '/api/my-allocations':            ['get'],
  '/api/project-health':            ['get'],
  '/api/dashboard/metrics':         ['get'],
  '/api/employees':                 ['get'],
  '/api/clients':                   ['get'],
  '/api/squads':                    ['get'],
  '/api/crm/opportunities':         ['get'],
};

describe('openApiDocument structure', () => {
  it('has valid top-level fields', () => {
    expect(openApiDocument.openapi).toBe('3.0.3');
    expect(openApiDocument.info.title).toBe('Lumina API');
    expect(openApiDocument.info.version).toBe('1.5.0');
  });

  it('has servers defined', () => {
    expect(openApiDocument.servers).toHaveLength(2);
  });

  it('has security scheme', () => {
    expect(openApiDocument.components.securitySchemes.sessionCookie).toBeDefined();
  });

  it('has ErrorResponse schema', () => {
    expect(openApiDocument.components.schemas.ErrorResponse).toBeDefined();
  });
});

describe('openApiDocument paths inventory', () => {
  const specPaths = Object.keys(openApiDocument.paths).sort();
  const expectedPathList = Object.keys(EXPECTED_PATHS).sort();

  it(`has ${expectedPathList.length} unique paths registered`, () => {
    expect(specPaths).toEqual(expectedPathList);
  });

  it.each(Object.entries(EXPECTED_PATHS))(
    'has %s with %i methods (%s)',
    (path, methods) => {
      const pathItem = (openApiDocument.paths as any)[path];
      expect(pathItem).toBeDefined();
      for (const method of methods) {
        expect(pathItem[method]).toBeDefined();
      }
    },
  );
});

describe('openApiDocument tags', () => {
  it('documents Claim canonical percentage input, reviewer, replay and conflict', () => {
    const spec = openApiDocument as any;
    expect(spec.components.schemas.CreateClaimInput.required).toContain('assignedReviewerId');
    expect(spec.components.schemas.CreateClaimInput.properties.claimWorkload.maximum).toBe(100);
    expect(spec.paths['/api/allocations/claims/{id}'].patch.responses['409']).toBeDefined();
    expect(spec.paths['/api/allocations/claims/{id}'].patch.responses['200'].description).toMatch(/replay/i);
  });
  it('has all expected tags', () => {
    expect(openApiDocument.tags.length).toBeGreaterThanOrEqual(10);
  });
});

// Run after the original describe to avoid TS issues with the `paths` iteration
describe('openApiDocument tags integration check', () => {
  it('every tag used in paths is registered', () => {
    const specTags = openApiDocument.tags.map((t) => t.name);
    const usedTags = new Set<string>();

    for (const pathItem of Object.values(openApiDocument.paths)) {
      for (const key of Object.keys(pathItem)) {
        const op = (pathItem as any)[key];
        if (typeof op === 'object' && op?.tags) {
          for (const tag of op.tags) {
            usedTags.add(tag);
          }
        }
      }
    }

    for (const tag of usedTags) {
      expect(specTags).toContain(tag);
    }
  });
});
