/**
 * RBAC Permission Definitions for Lumina PMO
 * 
 * Roles:
 *   Admin  — Full access to everything
 *   PMO    — Full PMO view, can see all finance, manage allocations
 *   PM     — Own projects only: RAID, PnL, Milestones, Actions, Weekly
 *   Member — Dashboard + My Allocations only
 * 
 * Resources (match frontend route slugs):
 *   dashboard, projects, employees, allocations, claims, availability,
 *   my-allocations, raid, pnl, milestones, weekly-reports, actions, checklist,
 *   contracts, payments, budgets, expenses, logwork, rbac, crm, skill-dashboard
 */

import { displayRole } from './roles';

const PERMISSIONS = [
  // ─── ADMIN ──────────────────────────────────────────────────────────────────
  { role: 'Admin', resource: '*', action: 'read', scope: 'all', description: 'Admin: read everything' },
  { role: 'Admin', resource: '*', action: 'write', scope: 'all', description: 'Admin: write everything' },

  // ─── PMO ───────────────────────────────────────────────────────────────────
  { role: 'PMO', resource: 'dashboard', action: 'read', scope: 'all', description: null },
  { role: 'PMO', resource: 'projects', action: 'read', scope: 'all', description: null },
  { role: 'PMO', resource: 'employees', action: 'read', scope: 'all', description: null },
  { role: 'PMO', resource: 'allocations', action: 'read', scope: 'all', description: null },
  { role: 'PMO', resource: 'allocations', action: 'write', scope: 'all', description: null },
  { role: 'PMO', resource: 'claims', action: 'read', scope: 'all', description: null },
  { role: 'PMO', resource: 'claims', action: 'write', scope: 'all', description: null },
  { role: 'PMO', resource: 'availability', action: 'read', scope: 'all', description: null },
  { role: 'PMO', resource: 'my-allocations', action: 'read', scope: 'own', description: null },
  { role: 'PMO', resource: 'raid', action: 'read', scope: 'all', description: null },
  { role: 'PMO', resource: 'raid', action: 'write', scope: 'all', description: null },
  { role: 'PMO', resource: 'pnl', action: 'read', scope: 'all', description: null },
  { role: 'PMO', resource: 'milestones', action: 'read', scope: 'all', description: null },
  { role: 'PMO', resource: 'milestones', action: 'write', scope: 'all', description: null },
  { role: 'PMO', resource: 'weekly-reports', action: 'read', scope: 'all', description: null },
  { role: 'PMO', resource: 'actions', action: 'read', scope: 'all', description: null },
  { role: 'PMO', resource: 'actions', action: 'write', scope: 'all', description: null },
  { role: 'PMO', resource: 'checklist', action: 'read', scope: 'all', description: null },
  { role: 'PMO', resource: 'contracts', action: 'read', scope: 'all', description: null },
  { role: 'PMO', resource: 'payments', action: 'read', scope: 'all', description: null },
  { role: 'PMO', resource: 'budgets', action: 'read', scope: 'all', description: null },
  { role: 'PMO', resource: 'expenses', action: 'read', scope: 'all', description: null },
  { role: 'PMO', resource: 'logwork', action: 'read', scope: 'all', description: null },
  { role: 'PMO', resource: 'crm', action: 'read', scope: 'all', description: null },
  { role: 'PMO', resource: 'skill-dashboard', action: 'read', scope: 'all', description: null },
  { role: 'PMO', resource: 'skill-dashboard', action: 'write', scope: 'all', description: null },

  // ─── PM ────────────────────────────────────────────────────────────────────
  { role: 'PM', resource: 'dashboard', action: 'read', scope: 'all', description: null },
  { role: 'PM', resource: 'projects', action: 'read', scope: 'own', description: null },
  { role: 'PM', resource: 'projects', action: 'write', scope: 'own', description: null },
  { role: 'PM', resource: 'employees', action: 'read', scope: 'all', description: null },
  { role: 'PM', resource: 'allocations', action: 'read', scope: 'own', description: null },
  { role: 'PM', resource: 'claims', action: 'read', scope: 'own', description: null },
  { role: 'PM', resource: 'my-allocations', action: 'read', scope: 'own', description: null },
  { role: 'PM', resource: 'availability', action: 'read', scope: 'all', description: null },
  { role: 'PM', resource: 'raid', action: 'read', scope: 'own', description: null },
  { role: 'PM', resource: 'raid', action: 'write', scope: 'own', description: null },
  { role: 'PM', resource: 'pnl', action: 'read', scope: 'own', description: null },
  { role: 'PM', resource: 'milestones', action: 'read', scope: 'own', description: null },
  { role: 'PM', resource: 'milestones', action: 'write', scope: 'own', description: null },
  { role: 'PM', resource: 'weekly-reports', action: 'read', scope: 'own', description: null },
  { role: 'PM', resource: 'weekly-reports', action: 'write', scope: 'own', description: null },
  { role: 'PM', resource: 'actions', action: 'read', scope: 'own', description: null },
  { role: 'PM', resource: 'actions', action: 'write', scope: 'own', description: null },
  { role: 'PM', resource: 'checklist', action: 'read', scope: 'own', description: null },
  { role: 'PM', resource: 'budgets', action: 'read', scope: 'own', description: null },
  { role: 'PM', resource: 'payments', action: 'read', scope: 'own', description: null },

  // ─── Member ────────────────────────────────────────────────────────────────
  { role: 'Member', resource: 'dashboard', action: 'read', scope: 'all', description: null },
  { role: 'Member', resource: 'my-allocations', action: 'read', scope: 'own', description: null },
  { role: 'Member', resource: 'projects', action: 'read', scope: 'all', description: null },
];

// Canonical UI/DB labels, with short names supported by session normalization.
export const DEFAULT_PERMISSIONS = PERMISSIONS.map(permission => ({ ...permission, role: displayRole(permission.role) }));

// These roles have no PM mutation authority. Start with the Employee baseline;
// bootstrap preserves any existing custom permission matrix.
for (const role of ['Account Manager', 'Squad Lead', 'Chapter Lead']) {
  DEFAULT_PERMISSIONS.push(...PERMISSIONS.filter(p => p.role === 'Member').map(p => ({ ...p, role })));
}
