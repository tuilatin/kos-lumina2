import { DEFAULT_PERMISSIONS } from '../services/defaultPermissions';
import {
  requireSkillDashboardAdmin,
  requireSkillDashboardPmo,
  requireSkillDashboardRole,
} from '../middleware/skillDashboardRbac';
import { UnauthorizedError, ForbiddenError } from '../errors';

describe('SD-07: Skill Dashboard RBAC Permissions', () => {
  describe('DEFAULT_PERMISSIONS configuration', () => {
    it('grants read and write permissions on skill-dashboard to PMO', () => {
      const pmoRead = DEFAULT_PERMISSIONS.find(
        (p) => p.role === 'PMO' && p.resource === 'skill-dashboard' && p.action === 'read'
      );
      const pmoWrite = DEFAULT_PERMISSIONS.find(
        (p) => p.role === 'PMO' && p.resource === 'skill-dashboard' && p.action === 'write'
      );

      expect(pmoRead).toBeDefined();
      expect(pmoRead?.scope).toBe('all');
      expect(pmoWrite).toBeDefined();
      expect(pmoWrite?.scope).toBe('all');
    });

    it('grants wildcard permissions to Admin', () => {
      const adminWildcardRead = DEFAULT_PERMISSIONS.find(
        (p) => p.role === 'Admin' && p.resource === '*' && p.action === 'read'
      );
      const adminWildcardWrite = DEFAULT_PERMISSIONS.find(
        (p) => p.role === 'Admin' && p.resource === '*' && p.action === 'write'
      );

      expect(adminWildcardRead).toBeDefined();
      expect(adminWildcardWrite).toBeDefined();
    });

    it('does not grant skill-dashboard resource permissions to disallowed roles', () => {
      const disallowedRoles = [
        'Project Manager',
        'PM',
        'Employee',
        'Member',
        'Squad Lead',
        'Chapter Lead',
        'Account Manager',
      ];

      for (const role of disallowedRoles) {
        const hasSkillDashboardPerm = DEFAULT_PERMISSIONS.some(
          (p) => p.role === role && p.resource === 'skill-dashboard'
        );
        expect(hasSkillDashboardPerm).toBe(false);
      }
    });
  });

  describe('requireSkillDashboardRole middleware', () => {
    let mockReq: any;
    let mockRes: any;
    let next: jest.Mock;

    beforeEach(() => {
      mockReq = {};
      mockRes = {};
      next = jest.fn();
    });

    it('returns UnauthorizedError (401) when user is not authenticated', () => {
      requireSkillDashboardRole(mockReq, mockRes, next);

      expect(next).toHaveBeenCalledTimes(1);
      const error = next.mock.calls[0][0];
      expect(error).toBeInstanceOf(UnauthorizedError);
      expect(error.statusCode).toBe(401);
      expect(error.code).toBe('UNAUTHORIZED');
      expect(error.message).toBe('Unauthorized');
    });

    it.each([
      ['Project Manager'],
      ['PM'],
      ['Employee'],
      ['Member'],
      ['Squad Lead'],
      ['Chapter Lead'],
      ['Account Manager'],
      ['RandomRole'],
    ])('returns ForbiddenError (403) when user has disallowed role: %s', (role) => {
      mockReq.user = { sub: 'emp-1', role };

      requireSkillDashboardRole(mockReq, mockRes, next);

      expect(next).toHaveBeenCalledTimes(1);
      const error = next.mock.calls[0][0];
      expect(error).toBeInstanceOf(ForbiddenError);
      expect(error.statusCode).toBe(403);
      expect(error.code).toBe('FORBIDDEN');
      expect(error.message).toBe('Access denied. Skill Dashboard requires Admin or PMO role.');
    });

    it('calls next() successfully when user has Admin role', () => {
      mockReq.user = { sub: 'admin-1', role: 'Admin' };

      requireSkillDashboardRole(mockReq, mockRes, next);

      expect(next).toHaveBeenCalledTimes(1);
      expect(next).toHaveBeenCalledWith();
    });

    it('calls next() successfully when user has PMO role', () => {
      mockReq.user = { sub: 'pmo-1', role: 'PMO' };

      requireSkillDashboardRole(mockReq, mockRes, next);

      expect(next).toHaveBeenCalledTimes(1);
      expect(next).toHaveBeenCalledWith();
    });

    describe('requireSkillDashboardAdmin middleware', () => {
      it('allows only Admin users to unlock periods', () => {
        const req: any = { user: { sub: 'admin-1', role: 'Admin' } };
        const next = jest.fn();

        requireSkillDashboardAdmin(req, {} as any, next);

        expect(next).toHaveBeenCalledWith();
      });

      it('rejects PMO users from unlocking periods', () => {
        const req: any = { user: { sub: 'pmo-1', role: 'PMO' } };
        const next = jest.fn();

        requireSkillDashboardAdmin(req, {} as any, next);

        expect(next).toHaveBeenCalledWith(expect.objectContaining({
          statusCode: 403,
          message: 'Only Admins can unlock assessment periods.',
        }));
      });
    });

    describe('requireSkillDashboardPmo middleware', () => {
      it('allows PMO users to request unlocks', () => {
        const req: any = { user: { sub: 'pmo-1', role: 'PMO' } };
        const next = jest.fn();

        requireSkillDashboardPmo(req, {} as any, next);

        expect(next).toHaveBeenCalledWith();
      });

      it('rejects Admin users from using the PMO unlock request flow', () => {
        const req: any = { user: { sub: 'admin-1', role: 'Admin' } };
        const next = jest.fn();

        requireSkillDashboardPmo(req, {} as any, next);

        expect(next).toHaveBeenCalledWith(expect.objectContaining({
          statusCode: 403,
          message: 'Only PMOs can request assessment period unlocks.',
        }));
      });
    });
  });
});
