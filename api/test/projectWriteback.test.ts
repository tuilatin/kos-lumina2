import express from 'express';
import request from 'supertest';

const prismaMock = {
  project: {
    findUnique: jest.fn(),
    update: jest.fn(),
  },
};

const getProjectWritebackModeMock = jest.fn();
const updateByIdMock = jest.fn();

jest.mock('../src/db', () => ({
  __esModule: true,
  default: prismaMock,
}));

jest.mock('../src/middleware/auth', () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.user = { role: 'Admin', sub: 'EMP_ADMIN' };
    next();
  },
  requireRole: (..._roles: string[]) => (_req: any, _res: any, next: any) => next(),
  getPmScope: () => ({}),
  getRelationPmScope: () => ({}),
  getPmProjectIds: jest.fn(),
}));

jest.mock('../src/services/appSettings', () => ({
  PROJECT_WRITEBACK_MODES: {
    DB_ONLY: 'db_only',
    DB_AND_SHEETS: 'db_and_sheets',
  },
  getProjectWritebackMode: (...args: any[]) => getProjectWritebackModeMock(...args),
}));

jest.mock('../src/services/GoogleSheetsWriteback', () => ({
  googleSheetsWritebackService: {
    updateById: (...args: any[]) => updateByIdMock(...args),
  },
}));

const createApp = async () => {
  const routes = (await import('../src/routes/projects')).default;
  const app = express();
  app.use(express.json());
  app.use('/api/projects', routes);
  return app;
};

const existingProject = { id: 'HDR999', pmId: 'EMP_PM' };
const updatedProject = {
  id: 'HDR999',
  name: 'HDR Project',
  endDate: new Date('2026-06-30T00:00:00.000Z'),
};

describe('project edit writeback mode', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    prismaMock.project.findUnique.mockResolvedValue(existingProject);
    prismaMock.project.update.mockResolvedValue(updatedProject);
  });

  it('saves DB only and does not call Google Sheets writeback by default', async () => {
    getProjectWritebackModeMock.mockResolvedValue('db_only');
    const app = await createApp();

    const res = await request(app)
      .patch('/api/projects/HDR999')
      .send({ name: 'HDR Project', endDate: '2026-06-30' })
      .expect(200);

    expect(prismaMock.project.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'HDR999' },
      data: expect.objectContaining({ endDate: new Date('2026-06-30') }),
    }));
    expect(updateByIdMock).not.toHaveBeenCalled();
    expect(res.body.sync).toMatchObject({
      mode: 'db_only',
      status: 'local-only',
      appliedFields: ['name', 'endDate'],
    });
  });

  it('writes editable project changes to Google Sheets when global mode enables writeback', async () => {
    getProjectWritebackModeMock.mockResolvedValue('db_and_sheets');
    updateByIdMock.mockResolvedValue({
      updatedCells: 2,
      status: 'full',
      appliedFields: ['name', 'endDate'],
      skippedFields: [],
      skippedFormulaCells: 0,
    });
    const app = await createApp();

    const res = await request(app)
      .patch('/api/projects/HDR999')
      .send({ name: 'HDR Project', endDate: '2026-06-30' })
      .expect(200);

    expect(updateByIdMock).toHaveBeenCalledWith('project', 'HDR999', {
      name: 'HDR Project',
      endDate: '2026-06-30',
    }, {
      triggeredBy: 'EMP_ADMIN',
    });
    expect(res.body.sync).toMatchObject({
      mode: 'db_and_sheets',
      status: 'full',
      target: 'Lumina DB + Google Sheets',
      updatedCells: 2,
    });
  });

  it('surfaces the typed error code and details when writeback throws a ConflictError', async () => {
    const { ConflictError } = await import('../src/errors');
    getProjectWritebackModeMock.mockResolvedValue('db_and_sheets');
    updateByIdMock.mockRejectedValue(
      new ConflictError('Record "HDR999" matched 2 rows', {
        sheet: 'Projects',
        recordId: 'HDR999',
        rowCount: 2,
        rowIndices: [2, 3],
      }),
    );
    const app = await createApp();

    // DB write already succeeded, so the endpoint still returns 200 with a
    // soft `sync.partial` payload — but now carrying the CONFLICT code so the
    // Admin UI can distinguish a duplicate-row refusal from other failures.
    const res = await request(app)
      .patch('/api/projects/HDR999')
      .send({ name: 'HDR Project' })
      .expect(200);

    expect(res.body.sync).toMatchObject({
      status: 'partial',
      errorCode: 'CONFLICT',
      errorDetails: { sheet: 'Projects', rowCount: 2, rowIndices: [2, 3] },
    });
  });

  it('surfaces NOT_FOUND code when writeback throws a NotFoundError', async () => {
    const { NotFoundError } = await import('../src/errors');
    getProjectWritebackModeMock.mockResolvedValue('db_and_sheets');
    updateByIdMock.mockRejectedValue(new NotFoundError('Record "HDR999" was not found'));
    const app = await createApp();

    const res = await request(app)
      .patch('/api/projects/HDR999')
      .send({ name: 'HDR Project' })
      .expect(200);

    expect(res.body.sync).toMatchObject({
      status: 'partial',
      errorCode: 'NOT_FOUND',
    });
    expect(res.body.sync.errorDetails).toBeUndefined();
  });
});
