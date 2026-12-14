import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import FrameworkManagementModal from '../components/skill-dashboard/FrameworkManagementModal';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
}));

vi.mock('../lib/api', () => ({
  default: {
    get: mocks.get,
    post: mocks.post,
    patch: mocks.patch,
  },
}));

const MOCK_GROUPS_RESPONSE = [
  {
    id: 'grp-data',
    frameworkId: 'fw-lumina-v1',
    code: 'GRP-DATA',
    name: 'Data Engineering',
    description: 'Core data pipelines, stream processing, and analytics storage infrastructure.',
    targetLevel: 3,
    status: 'ACTIVE',
    displayOrder: 1,
    skills: [
      { id: 'sk-data-01', groupId: 'grp-data', code: 'SKL-DATA-01', name: 'SQL & Query Optimization', description: 'Complex queries', targetLevel: 4, status: 'ACTIVE', displayOrder: 1, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
      { id: 'sk-data-02', groupId: 'grp-data', code: 'SKL-DATA-02', name: 'ETL & Data Warehousing', description: 'Data pipelines', targetLevel: 3, status: 'ACTIVE', displayOrder: 2, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
      { id: 'sk-data-03', groupId: 'grp-data', code: 'SKL-DATA-03', name: 'Stream Processing (Kafka / Flink)', description: 'Real-time event streams', targetLevel: 3, status: 'ACTIVE', displayOrder: 3, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
      { id: 'sk-data-04', groupId: 'grp-data', code: 'SKL-DATA-04', name: 'Data Governance & Lineage', description: 'Compliance', targetLevel: 3, status: 'ACTIVE', displayOrder: 4, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
    ],
  },
  {
    id: 'grp-ai',
    frameworkId: 'fw-lumina-v1',
    code: 'GRP-AI',
    name: 'Agentic AI & FDE',
    description: 'Competencies in building AI Agent systems, RAG architectures, LLM evaluation, and Forward-Deployed Engineering.',
    targetLevel: 4,
    status: 'ACTIVE',
    displayOrder: 2,
    skills: [
      { id: 'sk-ai-01', groupId: 'grp-ai', code: 'SKL-AI-01', name: 'Prompt & Context Engineering', description: 'Prompt engineering', targetLevel: 4, status: 'ACTIVE', displayOrder: 1, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
      { id: 'sk-ai-02', groupId: 'grp-ai', code: 'SKL-AI-02', name: 'RAG Architecture', description: 'Dense retrieval', targetLevel: 4, status: 'ACTIVE', displayOrder: 2, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
      { id: 'sk-ai-old', groupId: 'grp-ai', code: 'SKL-AI-OLD', name: 'Legacy Dialogflow v1 (Deprecated)', description: 'Legacy rule-based chatbot', targetLevel: 2, status: 'INACTIVE', displayOrder: 5, createdAt: '2025-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
    ],
  },
  {
    id: 'grp-swe',
    frameworkId: 'fw-lumina-v1',
    code: 'GRP-SWE',
    name: 'Software Engineering',
    description: 'Modern full-stack web technologies, distributed services, and clean architecture.',
    targetLevel: 3,
    status: 'ACTIVE',
    displayOrder: 3,
    skills: [
      { id: 'sk-swe-01', groupId: 'grp-swe', code: 'SKL-SWE-01', name: 'React, TypeScript & Tailwind', description: 'UI components', targetLevel: 3, status: 'ACTIVE', displayOrder: 1, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
      { id: 'sk-swe-02', groupId: 'grp-swe', code: 'SKL-SWE-02', name: 'Node.js & Express / NestJS', description: 'Microservices', targetLevel: 3, status: 'ACTIVE', displayOrder: 2, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
    ],
  },
];

describe('SD-27: FrameworkManagementModal Component - Tab 1 Capability Groups UI & Integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.get.mockImplementation((url: string) => {
      if (url === '/api/skill-dashboard/groups') {
        return Promise.resolve({ data: MOCK_GROUPS_RESPONSE });
      }
      return Promise.resolve({ data: [] });
    });
    mocks.post.mockResolvedValue({ data: {} });
    mocks.patch.mockResolvedValue({ data: {} });
  });

  it('does not render when isOpen is false', () => {
    render(<FrameworkManagementModal isOpen={false} onClose={vi.fn()} />);
    expect(screen.queryByTestId('framework-management-modal')).not.toBeInTheDocument();
  });

  it('renders Capability Framework & Skill Catalog Management header and action buttons', () => {
    render(<FrameworkManagementModal isOpen={true} onClose={vi.fn()} />);

    expect(screen.getByTestId('framework-management-modal')).toBeInTheDocument();
    expect(screen.getByTestId('framework-management-title')).toHaveTextContent(
      'Capability Framework & Skill Catalog Management'
    );
    expect(screen.getByTestId('close-framework-modal-button')).toHaveTextContent(
      'Close / Dashboard'
    );
    expect(screen.getByTestId('add-capability-group-button')).toHaveTextContent(
      'Add Capability Group'
    );
    expect(screen.getByTestId('add-new-skill-button')).toHaveTextContent('Add New Skill');
  });

  it('renders Section 1 (Capability Groups in Framework) and Section 2 (Skills in selected group)', async () => {
    render(
      <FrameworkManagementModal
        isOpen={true}
        onClose={vi.fn()}
        initialSelectedGroupId="grp-ai"
      />
    );

    // Section 1 Groups
    expect(screen.getByText('1. Capability Groups in Framework')).toBeInTheDocument();
    expect(await screen.findByTestId('catalog-group-row-grp-data')).toHaveTextContent('Data Engineering');
    expect(screen.getByTestId('catalog-group-row-grp-ai')).toHaveTextContent(
      'Agentic AI & FDE (Selected)'
    );
    expect(screen.getByTestId('catalog-group-row-grp-swe')).toHaveTextContent(
      'Software Engineering'
    );

    // Section 2 Skills for Agentic AI & FDE
    expect(screen.getByTestId('catalog-skills-section-title')).toHaveTextContent(
      '2. Skills in “Agentic AI & FDE”'
    );
    expect(screen.getByTestId('catalog-skill-row-sk-ai-01')).toHaveTextContent(
      'Prompt & Context Engineering'
    );
    expect(screen.getByTestId('catalog-skill-row-sk-ai-02')).toHaveTextContent('RAG Architecture');
    expect(screen.getByTestId('catalog-skill-row-sk-ai-old')).toHaveTextContent(
      'Legacy Dialogflow v1 (Deprecated)'
    );
  });

  it('connects group list with GET /api/skill-dashboard/groups when modal opens', async () => {
    const fetchedGroups = [
      {
        id: 'grp-mobile',
        frameworkId: 'fw-lumina-v1',
        code: 'GRP-MOB',
        name: 'Mobile Engineering',
        description: 'iOS and Android capabilities',
        targetLevel: 3,
        status: 'ACTIVE' as const,
        displayOrder: 1,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ];

    mocks.get.mockResolvedValueOnce({ data: fetchedGroups });

    render(<FrameworkManagementModal isOpen={true} onClose={vi.fn()} />);

    expect(mocks.get).toHaveBeenCalledWith('/api/skill-dashboard/groups');
    expect(await screen.findByTestId('catalog-group-row-grp-mobile')).toHaveTextContent(
      'Mobile Engineering'
    );
    expect(screen.getByTestId('catalog-group-status-grp-mobile')).toHaveTextContent('Active');
  });

  it('renders Create Capability Group form matching the Reference Design layout', async () => {
    render(<FrameworkManagementModal isOpen={true} onClose={vi.fn()} />);

    // Click Add Capability Group
    fireEvent.click(screen.getByTestId('add-capability-group-button'));

    expect(screen.getByTestId('group-form-modal')).toBeInTheDocument();
    expect(screen.getByTestId('group-form-title')).toHaveTextContent('Add / Edit Capability Group');
    expect(
      screen.getByText(
        'Configure capability group, expected target level, display order, and active status.'
      )
    ).toBeInTheDocument();

    // 1. Applicable Capability Framework (readonly with ACTIVE badge)
    expect(screen.getByTestId('group-framework-display')).toHaveTextContent(
      'Lumina Tech Competency Framework'
    );
    expect(screen.getByTestId('group-framework-display')).toHaveTextContent('ACTIVE');

    // 2. Code & 3. Display Order
    expect(screen.getByTestId('group-code-input')).toBeInTheDocument();
    expect(screen.getByTestId('group-display-order-input')).toBeInTheDocument();

    // 4. Name
    expect(screen.getByTestId('group-name-input')).toBeInTheDocument();

    // 5. Description & character counter
    expect(screen.getByTestId('group-description-input')).toBeInTheDocument();
    expect(screen.getByTestId('group-description-counter')).toHaveTextContent('0 / 500 chars');

    // 6. Expected Target Level buttons — 7 lựa chọn: Auto, 0.0, 1.0, 2.0, 3.0, 4.0, 5.0
    expect(screen.getByTestId('group-target-level-selected-badge')).toHaveTextContent(
      'Selected: Auto'
    );
    expect(screen.getByTestId('target-level-btn-auto')).toBeInTheDocument();
    expect(screen.getByTestId('target-level-btn-0.0')).toBeInTheDocument(); // mức 0 phải có
    expect(screen.getByTestId('target-level-btn-1.0')).toBeInTheDocument();
    expect(screen.getByTestId('target-level-btn-2.0')).toBeInTheDocument();
    expect(screen.getByTestId('target-level-btn-3.0')).toBeInTheDocument();
    expect(screen.queryByTestId('target-level-btn-3.5')).not.toBeInTheDocument(); // 3.5 bị xóa theo API Contract SD-03
    expect(screen.getByTestId('target-level-btn-4.0')).toBeInTheDocument();
    expect(screen.getByTestId('target-level-btn-5.0')).toBeInTheDocument();

    // 7. Status card & toggle switch
    expect(screen.getByTestId('group-status-card')).toHaveTextContent('Active');
    expect(screen.getByTestId('group-status-toggle')).toHaveAttribute('aria-checked', 'true');

    // Footer buttons
    expect(screen.getByTestId('group-form-cancel-btn')).toHaveTextContent('Cancel');
    expect(screen.getByTestId('group-form-submit-btn')).toHaveTextContent('Save Capability Group');

    // Cancel closes form
    fireEvent.click(screen.getByTestId('group-form-cancel-btn'));
    expect(screen.queryByTestId('group-form-modal')).not.toBeInTheDocument();
  });

  it('enforces description 500 character limit and updates counter', () => {
    render(<FrameworkManagementModal isOpen={true} onClose={vi.fn()} />);

    fireEvent.click(screen.getByTestId('add-capability-group-button'));

    const descInput = screen.getByTestId('group-description-input') as HTMLTextAreaElement;
    const longText = 'A'.repeat(520);

    fireEvent.change(descInput, { target: { value: longText } });

    // Enforced at 500 characters
    expect(descInput.value.length).toBe(500);
    expect(screen.getByTestId('group-description-counter')).toHaveTextContent('500 / 500 chars');
  });

  it('renders Target Level buttons for all valid integer levels (Auto, 0–5) and excludes 3.5 per API Contract SD-03', () => {
    render(<FrameworkManagementModal isOpen={true} onClose={vi.fn()} />);

    fireEvent.click(screen.getByTestId('add-capability-group-button'));

    // 7 nút đầy đủ: Auto, 0.0, 1.0, 2.0, 3.0, 4.0, 5.0 — không có 3.5
    expect(screen.getByTestId('target-level-btn-auto')).toBeInTheDocument();
    expect(screen.getByTestId('target-level-btn-0.0')).toBeInTheDocument(); // mức 0 phải có
    expect(screen.getByTestId('target-level-btn-1.0')).toBeInTheDocument();
    expect(screen.getByTestId('target-level-btn-2.0')).toBeInTheDocument();
    expect(screen.getByTestId('target-level-btn-3.0')).toBeInTheDocument();
    expect(screen.queryByTestId('target-level-btn-3.5')).not.toBeInTheDocument();
    expect(screen.getByTestId('target-level-btn-4.0')).toBeInTheDocument();
    expect(screen.getByTestId('target-level-btn-5.0')).toBeInTheDocument();

    // Chọn 0.0 → badge cập nhật
    fireEvent.click(screen.getByTestId('target-level-btn-0.0'));
    expect(screen.getByTestId('group-target-level-selected-badge')).toHaveTextContent('Selected: 0.0');

    // Chọn 3.0 → badge cập nhật
    fireEvent.click(screen.getByTestId('target-level-btn-3.0'));
    expect(screen.getByTestId('group-target-level-selected-badge')).toHaveTextContent('Selected: 3.0');

    // Chọn Auto → badge cập nhật
    fireEvent.click(screen.getByTestId('target-level-btn-auto'));
    expect(screen.getByTestId('group-target-level-selected-badge')).toHaveTextContent('Selected: Auto');
  });

  it('toggles Status between Active and Inactive inside the form card', () => {
    render(<FrameworkManagementModal isOpen={true} onClose={vi.fn()} />);

    fireEvent.click(screen.getByTestId('add-capability-group-button'));

    const toggle = screen.getByTestId('group-status-toggle');
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByTestId('group-status-card')).toHaveTextContent('Active');

    // Toggle to Inactive
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByTestId('group-status-card')).toHaveTextContent('Inactive');

    // Toggle back to Active
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByTestId('group-status-card')).toHaveTextContent('Active');
  });

  it('submits valid new group calling POST /api/skill-dashboard/groups and updates table', async () => {
    const createdResponse = {
      id: 'grp-cloud',
      frameworkId: 'fw-lumina-v1',
      code: 'CLOUD',
      name: 'Cloud & Infrastructure',
      description: 'AWS and GCP architecture',
      targetLevel: 4,
      status: 'ACTIVE' as const,
      displayOrder: 10,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };

    mocks.post.mockResolvedValueOnce({ data: createdResponse });

    render(<FrameworkManagementModal isOpen={true} onClose={vi.fn()} />);

    fireEvent.click(screen.getByTestId('add-capability-group-button'));

    fireEvent.change(screen.getByTestId('group-code-input'), { target: { value: 'cloud' } });
    fireEvent.change(screen.getByTestId('group-name-input'), {
      target: { value: 'Cloud & Infrastructure' },
    });
    fireEvent.click(screen.getByTestId('target-level-btn-4.0'));
    fireEvent.change(screen.getByTestId('group-display-order-input'), {
      target: { value: '10' },
    });
    fireEvent.change(screen.getByTestId('group-description-input'), {
      target: { value: 'AWS and GCP architecture' },
    });

    fireEvent.click(screen.getByTestId('group-form-submit-btn'));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith('/api/skill-dashboard/groups', {
        frameworkId: 'fw-lumina-v1',
        code: 'CLOUD',
        name: 'Cloud & Infrastructure',
        description: 'AWS and GCP architecture',
        targetLevel: 4,
        displayOrder: 10,
        status: 'ACTIVE',
      });
    });

    expect(screen.queryByTestId('group-form-modal')).not.toBeInTheDocument();
    expect(await screen.findByTestId('catalog-group-row-grp-cloud')).toHaveTextContent(
      'Cloud & Infrastructure'
    );
  });

  it('opens Edit Capability Group form with prefilled values, submits PATCH and updates table', async () => {
    const updatedResponse = {
      id: 'grp-ai',
      frameworkId: 'fw-lumina-v1',
      code: 'GRP-AI',
      name: 'Agentic AI & Advanced FDE',
      description: 'Updated description',
      targetLevel: 4,
      status: 'ACTIVE' as const,
      displayOrder: 2,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-02T00:00:00.000Z',
    };

    mocks.patch.mockResolvedValueOnce({ data: updatedResponse });

    render(<FrameworkManagementModal isOpen={true} onClose={vi.fn()} />);

    // Click Edit on grp-ai
    fireEvent.click(await screen.findByTestId('edit-group-btn-grp-ai'));

    expect(screen.getByTestId('group-form-modal')).toBeInTheDocument();

    const nameInput = screen.getByTestId('group-name-input') as HTMLInputElement;
    expect(nameInput.value).toBe('Agentic AI & FDE');

    fireEvent.change(nameInput, { target: { value: 'Agentic AI & Advanced FDE' } });
    fireEvent.click(screen.getByTestId('target-level-btn-4.0'));

    fireEvent.click(screen.getByTestId('group-form-submit-btn'));

    await waitFor(() => {
      expect(mocks.patch).toHaveBeenCalledWith('/api/skill-dashboard/groups/grp-ai', {
        code: 'GRP-AI',
        name: 'Agentic AI & Advanced FDE',
        description: expect.any(String),
        targetLevel: 4,
        displayOrder: 2,
        status: 'ACTIVE',
      });
    });

    expect(screen.queryByTestId('group-form-modal')).not.toBeInTheDocument();
    expect(await screen.findByTestId('catalog-group-row-grp-ai')).toHaveTextContent(
      'Agentic AI & Advanced FDE'
    );
  });

  it('does NOT add group to table when Create API returns 404/error, preserves form inputs', async () => {
    mocks.post.mockRejectedValueOnce({
      response: {
        status: 404,
        data: {
          error: {
            message: 'Endpoint /api/skill-dashboard/groups not found',
          },
        },
      },
    });

    render(<FrameworkManagementModal isOpen={true} onClose={vi.fn()} />);

    fireEvent.click(screen.getByTestId('add-capability-group-button'));

    fireEvent.change(screen.getByTestId('group-code-input'), { target: { value: 'FAIL-GRP' } });
    fireEvent.change(screen.getByTestId('group-name-input'), { target: { value: 'Failed Group' } });

    fireEvent.click(screen.getByTestId('group-form-submit-btn'));

    expect(await screen.findByTestId('group-form-error')).toHaveTextContent(
      'Endpoint /api/skill-dashboard/groups not found'
    );

    // Form inputs must remain preserved and form stays open
    expect(screen.getByTestId('group-form-modal')).toBeInTheDocument();
    expect((screen.getByTestId('group-code-input') as HTMLInputElement).value).toBe('FAIL-GRP');
    expect((screen.getByTestId('group-name-input') as HTMLInputElement).value).toBe('Failed Group');

    // Group was NOT added to the table
    expect(screen.queryByTestId('catalog-group-row-grp-fail-grp')).not.toBeInTheDocument();
  });

  it('does NOT update group in table when Update API returns 404/error, preserves form inputs', async () => {
    mocks.patch.mockRejectedValueOnce({
      response: {
        status: 404,
        data: {
          error: {
            message: 'Group not found for update',
          },
        },
      },
    });

    render(<FrameworkManagementModal isOpen={true} onClose={vi.fn()} />);

    fireEvent.click(await screen.findByTestId('edit-group-btn-grp-ai'));

    const nameInput = screen.getByTestId('group-name-input') as HTMLInputElement;
    fireEvent.change(nameInput, { target: { value: 'Unsaved Edit Name' } });

    fireEvent.click(screen.getByTestId('group-form-submit-btn'));

    expect(await screen.findByTestId('group-form-error')).toHaveTextContent(
      'Group not found for update'
    );

    // Form remains open and inputs preserved
    expect(screen.getByTestId('group-form-modal')).toBeInTheDocument();
    expect((screen.getByTestId('group-name-input') as HTMLInputElement).value).toBe('Unsaved Edit Name');

    // Close form and check table did NOT change
    fireEvent.click(screen.getByTestId('close-group-form-btn'));
    expect(screen.getByTestId('catalog-group-row-grp-ai')).toHaveTextContent('Agentic AI & FDE');
  });

  it('does NOT toggle status in table when Enable/Disable API returns 404/error', async () => {
    mocks.patch.mockRejectedValueOnce({
      response: {
        status: 404,
        data: {
          error: {
            message: 'Route not found',
          },
        },
      },
    });

    render(
      <FrameworkManagementModal
        isOpen={true}
        onClose={vi.fn()}
        initialSelectedGroupId="grp-ai"
      />
    );

    expect(await screen.findByTestId('catalog-group-status-grp-ai')).toHaveTextContent('Active');

    // Click Disable
    fireEvent.click(screen.getByTestId('toggle-group-status-btn-grp-ai'));
    expect(screen.getByTestId('status-change-confirm-card')).toBeInTheDocument();

    // Confirm status change
    fireEvent.click(screen.getByTestId('confirm-status-change-btn'));

    await waitFor(() => {
      expect(mocks.patch).toHaveBeenCalledWith('/api/skill-dashboard/groups/grp-ai', {
        status: 'INACTIVE',
      });
    });

    // Confirmation closes, but status MUST REMAIN ACTIVE because API call failed!
    expect(screen.queryByTestId('status-change-confirm-card')).not.toBeInTheDocument();
    expect(screen.getByTestId('catalog-group-status-grp-ai')).toHaveTextContent('Active');
  });

  it('handles 409 CONFLICT error on create/edit and preserves form input', async () => {
    mocks.post.mockRejectedValueOnce({
      response: {
        status: 409,
        data: {
          error: {
            code: 'CONFLICT',
            message: "Mã nhóm năng lực 'DATA' đã tồn tại trong framework",
          },
        },
      },
    });

    render(<FrameworkManagementModal isOpen={true} onClose={vi.fn()} />);

    fireEvent.click(screen.getByTestId('add-capability-group-button'));

    fireEvent.change(screen.getByTestId('group-code-input'), { target: { value: 'DATA' } });
    fireEvent.change(screen.getByTestId('group-name-input'), { target: { value: 'Duplicate Group' } });

    fireEvent.click(screen.getByTestId('group-form-submit-btn'));

    expect(await screen.findByTestId('group-form-error')).toHaveTextContent(
      "Mã nhóm năng lực 'DATA' đã tồn tại trong framework"
    );

    // Form inputs must be PRESERVED
    expect(screen.getByTestId('group-form-modal')).toBeInTheDocument();
    expect((screen.getByTestId('group-code-input') as HTMLInputElement).value).toBe('DATA');
    expect((screen.getByTestId('group-name-input') as HTMLInputElement).value).toBe('Duplicate Group');
  });

  it('handles 400 VALIDATION_ERROR with field details and preserves form input', async () => {
    mocks.post.mockRejectedValueOnce({
      response: {
        status: 400,
        data: {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Dữ liệu request body không hợp lệ',
            details: [
              { path: 'code', message: 'Mã group không hợp lệ', code: 'invalid_string' },
            ],
          },
        },
      },
    });

    render(<FrameworkManagementModal isOpen={true} onClose={vi.fn()} />);

    fireEvent.click(screen.getByTestId('add-capability-group-button'));

    fireEvent.change(screen.getByTestId('group-code-input'), { target: { value: 'BAD!' } });
    fireEvent.change(screen.getByTestId('group-name-input'), { target: { value: 'Valid Name' } });

    fireEvent.click(screen.getByTestId('group-form-submit-btn'));

    expect(await screen.findByTestId('group-code-error')).toHaveTextContent(
      'Mã group không hợp lệ'
    );
    expect(screen.getByTestId('group-form-error')).toHaveTextContent(
      'Dữ liệu request body không hợp lệ'
    );

    // Form remains open and input preserved
    expect(screen.getByTestId('group-form-modal')).toBeInTheDocument();
    expect((screen.getByTestId('group-code-input') as HTMLInputElement).value).toBe('BAD!');
  });

  it('requires confirmation card before toggling Active/Inactive status and calls PATCH API successfully', async () => {
    mocks.patch.mockResolvedValueOnce({
      data: {
        id: 'grp-ai',
        status: 'INACTIVE',
      },
    });

    render(
      <FrameworkManagementModal
        isOpen={true}
        onClose={vi.fn()}
        initialSelectedGroupId="grp-ai"
      />
    );

    // Click Disable on GRP-AI
    expect(await screen.findByTestId('catalog-group-status-grp-ai')).toHaveTextContent('Active');
    fireEvent.click(screen.getByTestId('toggle-group-status-btn-grp-ai'));

    expect(screen.getByTestId('status-change-confirm-card')).toBeInTheDocument();
    expect(screen.getByTestId('status-change-confirm-title')).toHaveTextContent(
      'Confirm Disable Capability Group'
    );

    // Confirm status change
    fireEvent.click(screen.getByTestId('confirm-status-change-btn'));

    await waitFor(() => {
      expect(mocks.patch).toHaveBeenCalledWith('/api/skill-dashboard/groups/grp-ai', {
        status: 'INACTIVE',
      });
    });

    expect(screen.queryByTestId('status-change-confirm-card')).not.toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByTestId('catalog-group-status-grp-ai')).toHaveTextContent('Inactive');
    });
  });

  it('calls onClose when Close / Dashboard button is clicked', () => {
    const handleClose = vi.fn();
    render(<FrameworkManagementModal isOpen={true} onClose={handleClose} />);

    fireEvent.click(screen.getByTestId('close-framework-modal-button'));
    expect(handleClose).toHaveBeenCalledTimes(1);
  });
});

describe('SD-27: FrameworkManagementModal - Tab 2 Skills Management & Integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.get.mockImplementation((url: string) => {
      if (url === '/api/skill-dashboard/groups') {
        return Promise.resolve({ data: MOCK_GROUPS_RESPONSE });
      }
      return Promise.resolve({ data: [] });
    });
    mocks.post.mockResolvedValue({ data: {} });
    mocks.patch.mockResolvedValue({ data: {} });
  });

  it('opens Tab 2 (Skills) and renders group filter with --All-- by default and displays all skills', async () => {
    render(<FrameworkManagementModal isOpen={true} onClose={vi.fn()} />);
    await screen.findByTestId('catalog-group-row-grp-ai');

    // Switch to Tab 2
    fireEvent.click(screen.getByTestId('tab-skills'));

    expect(screen.getByTestId('tab-skills-content')).toBeInTheDocument();
    const filter = screen.getByTestId('skill-tab-group-filter') as HTMLSelectElement;
    expect(filter).toBeInTheDocument();
    // Default filter value is '' (--All--)
    expect(filter.value).toBe('');
    expect(screen.getByRole('option', { name: '--All--' })).toBeInTheDocument();

    // Table shows skills from all groups (e.g., AI, Data, SWE)
    expect(screen.getByTestId('skills-tab-table')).toBeInTheDocument();
    expect(screen.getByTestId('skills-tab-row-sk-ai-01')).toHaveTextContent(
      'Prompt & Context Engineering'
    );
    expect(screen.getByTestId('skills-tab-row-sk-data-01')).toHaveTextContent(
      'SQL & Query Optimization'
    );
    expect(screen.getByTestId('skills-tab-row-sk-swe-01')).toHaveTextContent(
      'React, TypeScript & Tailwind'
    );
    expect(screen.getByTestId('skills-tab-row-sk-ai-old')).toHaveTextContent(
      'Legacy Dialogflow v1 (Deprecated)'
    );

    // Badges
    expect(screen.getByTestId('skills-tab-status-sk-ai-01')).toHaveTextContent('Active');
    expect(screen.getByTestId('skills-tab-status-sk-ai-old')).toHaveTextContent('Inactive');
  });

  it('switches capability group in filter and displays correct skills for that group without leakage, and restores all skills on --All--', async () => {
    render(<FrameworkManagementModal isOpen={true} onClose={vi.fn()} />);
    await screen.findByTestId('catalog-group-row-grp-ai');

    fireEvent.click(screen.getByTestId('tab-skills'));

    // Switch filter to Data Engineering (grp-data)
    fireEvent.change(screen.getByTestId('skill-tab-group-filter'), {
      target: { value: 'grp-data' },
    });

    // Displays skills in grp-data
    expect(screen.getByTestId('skills-tab-row-sk-data-01')).toHaveTextContent(
      'SQL & Query Optimization'
    );
    expect(screen.getByTestId('skills-tab-row-sk-data-02')).toHaveTextContent(
      'ETL & Data Warehousing'
    );

    // Does NOT display skills from grp-ai or grp-swe
    expect(screen.queryByTestId('skills-tab-row-sk-ai-01')).not.toBeInTheDocument();
    expect(screen.queryByTestId('skills-tab-row-sk-swe-01')).not.toBeInTheDocument();

    // Switch back to --All--
    fireEvent.change(screen.getByTestId('skill-tab-group-filter'), {
      target: { value: '' },
    });

    // Displays skills from both grp-data and grp-ai again
    expect(screen.getByTestId('skills-tab-row-sk-data-01')).toBeInTheDocument();
    expect(screen.getByTestId('skills-tab-row-sk-ai-01')).toBeInTheDocument();
    expect(screen.getByTestId('skills-tab-row-sk-swe-01')).toBeInTheDocument();
  });

  it('renders only one Add New Skill button located in the Header (next to Add Capability Group) and opens form successfully', () => {
    render(<FrameworkManagementModal isOpen={true} onClose={vi.fn()} />);

    fireEvent.click(screen.getByTestId('tab-skills'));

    // In Tab 2, exactly one Add New Skill button exists and it is located in the Header
    expect(screen.getByTestId('add-new-skill-button')).toBeInTheDocument();
    expect(screen.queryByTestId('skill-tab-add-skill-button')).not.toBeInTheDocument();
    const addButtons = screen.getAllByRole('button', { name: /Add New Skill/i });
    expect(addButtons).toHaveLength(1);

    // Verify clicking it opens the form
    fireEvent.click(screen.getByTestId('add-new-skill-button'));
    expect(screen.getByTestId('skill-form-modal')).toBeInTheDocument();
    expect(screen.getByTestId('skill-form-title')).toHaveTextContent('Add / Edit New Skill');

    fireEvent.click(screen.getByTestId('skill-form-cancel-btn'));
    expect(screen.queryByTestId('skill-form-modal')).not.toBeInTheDocument();
  });

  it('opens skill-form-modal when header Add New Skill button is clicked without relying on backend API', async () => {
    // Backend API fails or is unavailable
    mocks.get.mockImplementation(async (url: string) => {
      if (url.includes('/api/skill-dashboard/groups')) {
        throw new Error('Backend API unavailable');
      }
      return { data: [] };
    });

    render(<FrameworkManagementModal isOpen={true} onClose={vi.fn()} />);

    // Click header Add New Skill button (not inside tab)
    const headerAddBtn = screen.getByTestId('add-new-skill-button');
    expect(headerAddBtn).toBeInTheDocument();
    fireEvent.click(headerAddBtn);

    // Form modal appears
    expect(screen.getByTestId('skill-form-modal')).toBeInTheDocument();

    // Title is Add / Edit New Skill
    expect(screen.getByTestId('skill-form-title')).toHaveTextContent('Add / Edit New Skill');

    // No fallback mock groups when API fails
    const groupSelect = screen.getByTestId('skill-group-select') as HTMLSelectElement;
    expect(groupSelect.value).toBe('');

    // Cancel closes form
    fireEvent.click(screen.getByTestId('skill-form-cancel-btn'));
    expect(screen.queryByTestId('skill-form-modal')).not.toBeInTheDocument();
  });

  it('assigns selected capability group when header Add New Skill button is clicked with initialSelectedGroupId', async () => {
    render(
      <FrameworkManagementModal
        isOpen={true}
        onClose={vi.fn()}
        initialSelectedGroupId="grp-data"
      />
    );
    await screen.findByTestId('catalog-group-row-grp-data');

    fireEvent.click(screen.getByTestId('add-new-skill-button'));

    expect(screen.getByTestId('skill-form-modal')).toBeInTheDocument();
    expect(screen.getByTestId('skill-form-title')).toHaveTextContent('Add / Edit New Skill');

    const groupSelect = screen.getByTestId('skill-group-select') as HTMLSelectElement;
    expect(groupSelect.value).toBe('grp-data');
  });

  it('renders Create Skill form matching Reference Design layout', async () => {
    render(<FrameworkManagementModal isOpen={true} onClose={vi.fn()} />);
    await screen.findByTestId('catalog-group-row-grp-ai');

    fireEvent.click(screen.getByTestId('tab-skills'));
    fireEvent.click(screen.getByTestId('add-new-skill-button'));

    expect(screen.getByTestId('skill-form-modal')).toBeInTheDocument();
    expect(screen.getByTestId('skill-form-title')).toHaveTextContent('Add / Edit New Skill');
    expect(
      screen.getByText(
        'Assign Skill to a Capability Group and ensure Skill Code uniqueness across the entire Framework.'
      )
    ).toBeInTheDocument();

    // 1. Parent Capability Group select (enabled when creating)
    const groupSelect = screen.getByTestId('skill-group-select') as HTMLSelectElement;
    expect(groupSelect).toBeInTheDocument();
    expect(groupSelect).not.toBeDisabled();
    expect(groupSelect.value).toBe('grp-ai');

    // 2. Code & 3. Column Order
    expect(screen.getByTestId('skill-code-input')).toBeInTheDocument();
    expect(screen.getByTestId('skill-display-order-input')).toBeInTheDocument();

    // 4. Name
    expect(screen.getByTestId('skill-name-input')).toBeInTheDocument();

    // 5. Description & counter
    expect(screen.getByTestId('skill-description-input')).toBeInTheDocument();
    expect(screen.getByTestId('skill-description-counter')).toHaveTextContent('0 / 500 chars');

    // 6. Target Level buttons: None, 0.0, 1.0, 2.0, 3.0, 4.0, 5.0 (NO 3.5)
    expect(screen.getByTestId('skill-target-level-btn-none')).toBeInTheDocument();
    expect(screen.getByTestId('skill-target-level-btn-0.0')).toBeInTheDocument();
    expect(screen.getByTestId('skill-target-level-btn-1.0')).toBeInTheDocument();
    expect(screen.getByTestId('skill-target-level-btn-2.0')).toBeInTheDocument();
    expect(screen.getByTestId('skill-target-level-btn-3.0')).toBeInTheDocument();
    expect(screen.getByTestId('skill-target-level-btn-4.0')).toBeInTheDocument();
    expect(screen.getByTestId('skill-target-level-btn-5.0')).toBeInTheDocument();
    expect(screen.queryByTestId('skill-target-level-btn-3.5')).not.toBeInTheDocument();

    // 7. Status card & toggle switch
    expect(screen.getByTestId('skill-status-card')).toHaveTextContent('Active');
    expect(screen.getByTestId('skill-status-toggle')).toHaveAttribute('aria-checked', 'true');

    // Cancel closes form
    fireEvent.click(screen.getByTestId('skill-form-cancel-btn'));
    expect(screen.queryByTestId('skill-form-modal')).not.toBeInTheDocument();
  });

  it('enforces description 500 character limit on skill form', () => {
    render(<FrameworkManagementModal isOpen={true} onClose={vi.fn()} />);

    fireEvent.click(screen.getByTestId('tab-skills'));
    fireEvent.click(screen.getByTestId('add-new-skill-button'));

    const descInput = screen.getByTestId('skill-description-input') as HTMLTextAreaElement;
    const longText = 'S'.repeat(530);

    fireEvent.change(descInput, { target: { value: longText } });

    expect(descInput.value.length).toBe(500);
    expect(screen.getByTestId('skill-description-counter')).toHaveTextContent('500 / 500 chars');
  });

  it('renders Skill Target Level buttons for valid integer levels only (and None/Inherit), excludes 3.5', () => {
    render(<FrameworkManagementModal isOpen={true} onClose={vi.fn()} />);

    fireEvent.click(screen.getByTestId('tab-skills'));
    fireEvent.click(screen.getByTestId('add-new-skill-button'));

    expect(screen.getByTestId('skill-target-level-selected-badge')).toHaveTextContent(
      'Custom Target: None'
    );

    // Click 2.0
    fireEvent.click(screen.getByTestId('skill-target-level-btn-2.0'));
    expect(screen.getByTestId('skill-target-level-selected-badge')).toHaveTextContent(
      'Custom Target: 2.0'
    );

    // Click 0.0
    fireEvent.click(screen.getByTestId('skill-target-level-btn-0.0'));
    expect(screen.getByTestId('skill-target-level-selected-badge')).toHaveTextContent(
      'Custom Target: 0.0'
    );

    // Click None (Inherit)
    fireEvent.click(screen.getByTestId('skill-target-level-btn-none'));
    expect(screen.getByTestId('skill-target-level-selected-badge')).toHaveTextContent(
      'Custom Target: None'
    );

    // 3.5 must NOT be an option
    expect(screen.queryByTestId('skill-target-level-btn-3.5')).not.toBeInTheDocument();
  });

  it('opens Edit Skill form with locked parent capability group and historical preservation notice', async () => {
    render(<FrameworkManagementModal isOpen={true} onClose={vi.fn()} />);
    await screen.findByTestId('catalog-group-row-grp-ai');

    fireEvent.click(screen.getByTestId('tab-skills'));
    fireEvent.click(screen.getByTestId('skill-tab-edit-btn-sk-ai-01'));

    expect(screen.getByTestId('skill-form-modal')).toBeInTheDocument();
    expect(screen.getByTestId('skill-form-title')).toHaveTextContent('Edit Skill');

    // Parent group is LOCKED (disabled) per API Contract SD-03
    const groupSelect = screen.getByTestId('skill-group-select') as HTMLSelectElement;
    expect(groupSelect).toBeDisabled();

    // Historical notice is displayed
    expect(screen.getByTestId('skill-history-note')).toHaveTextContent(
      'Skills with historical assessments should be set to INACTIVE instead of deleted.'
    );

    // Prefilled values
    expect((screen.getByTestId('skill-code-input') as HTMLInputElement).value).toBe('SKL-AI-01');
    expect((screen.getByTestId('skill-name-input') as HTMLInputElement).value).toBe(
      'Prompt & Context Engineering'
    );

    fireEvent.click(screen.getByTestId('close-skill-form-btn'));
    expect(screen.queryByTestId('skill-form-modal')).not.toBeInTheDocument();
  });

  it('validates required fields (code, name) and non-negative integer display order', async () => {
    render(<FrameworkManagementModal isOpen={true} onClose={vi.fn()} />);

    fireEvent.click(screen.getByTestId('tab-skills'));
    fireEvent.click(screen.getByTestId('add-new-skill-button'));

    // Clear code and name, submit
    fireEvent.change(screen.getByTestId('skill-code-input'), { target: { value: '' } });
    fireEvent.change(screen.getByTestId('skill-name-input'), { target: { value: '' } });
    fireEvent.change(screen.getByTestId('skill-display-order-input'), { target: { value: '-2' } });

    fireEvent.click(screen.getByTestId('skill-form-submit-btn'));

    expect(await screen.findByTestId('skill-code-error')).toHaveTextContent(
      'Skill Code is required'
    );
    expect(screen.getByTestId('skill-name-error')).toHaveTextContent(
      'Technical Skill Name is required'
    );
    expect(screen.getByTestId('skill-display-order-error')).toHaveTextContent(
      'Display Order must be a non-negative integer'
    );
    expect(mocks.post).not.toHaveBeenCalled();
  });

  it('validates duplicate Skill Code within the framework on the client side', async () => {
    render(<FrameworkManagementModal isOpen={true} onClose={vi.fn()} />);
    await screen.findByTestId('catalog-group-row-grp-ai');

    fireEvent.click(screen.getByTestId('tab-skills'));
    fireEvent.click(screen.getByTestId('add-new-skill-button'));

    // Attempt to use SKL-DATA-01 which belongs to grp-data
    fireEvent.change(screen.getByTestId('skill-code-input'), {
      target: { value: 'skl-data-01' },
    });
    fireEvent.change(screen.getByTestId('skill-name-input'), {
      target: { value: 'Duplicate Skill Name' },
    });

    fireEvent.click(screen.getByTestId('skill-form-submit-btn'));

    expect(await screen.findByTestId('skill-code-error')).toHaveTextContent(
      "Skill Code 'SKL-DATA-01' already exists in this framework."
    );
    expect(mocks.post).not.toHaveBeenCalled();
  });

  it('submits valid new skill calling POST /api/skill-dashboard/skills and updates table', async () => {
    const createdSkill = {
      id: 'sk-ai-05',
      groupId: 'grp-ai',
      code: 'SKL-AI-05',
      name: 'Multi-Agent Orchestration & Tool Calling',
      description: 'Design multi-agent collaboration workflows',
      targetLevel: 4,
      status: 'ACTIVE' as const,
      displayOrder: 5,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };

    mocks.post.mockResolvedValueOnce({ data: createdSkill });

    render(<FrameworkManagementModal isOpen={true} onClose={vi.fn()} />);

    fireEvent.click(screen.getByTestId('tab-skills'));
    fireEvent.click(screen.getByTestId('add-new-skill-button'));

    fireEvent.change(screen.getByTestId('skill-code-input'), { target: { value: 'skl-ai-05' } });
    fireEvent.change(screen.getByTestId('skill-name-input'), {
      target: { value: 'Multi-Agent Orchestration & Tool Calling' },
    });
    fireEvent.change(screen.getByTestId('skill-description-input'), {
      target: { value: 'Design multi-agent collaboration workflows' },
    });
    fireEvent.click(screen.getByTestId('skill-target-level-btn-4.0'));
    fireEvent.change(screen.getByTestId('skill-display-order-input'), { target: { value: '5' } });

    fireEvent.click(screen.getByTestId('skill-form-submit-btn'));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith('/api/skill-dashboard/skills', {
        groupId: 'grp-ai',
        code: 'SKL-AI-05',
        name: 'Multi-Agent Orchestration & Tool Calling',
        description: 'Design multi-agent collaboration workflows',
        targetLevel: 4,
        displayOrder: 5,
        status: 'ACTIVE',
      });
    });

    expect(screen.queryByTestId('skill-form-modal')).not.toBeInTheDocument();
    expect(await screen.findByTestId('skills-tab-row-sk-ai-05')).toHaveTextContent(
      'Multi-Agent Orchestration & Tool Calling'
    );
  });

  it('submits valid edit skill calling PATCH /api/skill-dashboard/skills/:skillId and updates table', async () => {
    const updatedSkill = {
      id: 'sk-ai-01',
      groupId: 'grp-ai',
      code: 'SKL-AI-01',
      name: 'Advanced Prompt & Context Engineering',
      description: 'Updated criteria',
      targetLevel: 5,
      status: 'ACTIVE' as const,
      displayOrder: 1,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-02T00:00:00.000Z',
    };

    mocks.patch.mockResolvedValueOnce({ data: updatedSkill });

    render(<FrameworkManagementModal isOpen={true} onClose={vi.fn()} />);
    await screen.findByTestId('catalog-group-row-grp-ai');

    fireEvent.click(screen.getByTestId('tab-skills'));
    fireEvent.click(screen.getByTestId('skill-tab-edit-btn-sk-ai-01'));

    const nameInput = screen.getByTestId('skill-name-input') as HTMLInputElement;
    fireEvent.change(nameInput, { target: { value: 'Advanced Prompt & Context Engineering' } });
    fireEvent.click(screen.getByTestId('skill-target-level-btn-5.0'));

    fireEvent.click(screen.getByTestId('skill-form-submit-btn'));

    await waitFor(() => {
      expect(mocks.patch).toHaveBeenCalledWith('/api/skill-dashboard/skills/sk-ai-01', {
        code: 'SKL-AI-01',
        name: 'Advanced Prompt & Context Engineering',
        description: expect.any(String),
        targetLevel: 5,
        displayOrder: 1,
        status: 'ACTIVE',
      });
    });

    expect(screen.queryByTestId('skill-form-modal')).not.toBeInTheDocument();
    expect(await screen.findByTestId('skills-tab-row-sk-ai-01')).toHaveTextContent(
      'Advanced Prompt & Context Engineering'
    );
  });

  it('handles 409 CONFLICT on skill create/edit and preserves form inputs', async () => {
    mocks.post.mockRejectedValueOnce({
      response: {
        status: 409,
        data: {
          error: {
            code: 'CONFLICT',
            message: "Mã skill 'SKL-NEW' đã tồn tại trong framework",
          },
        },
      },
    });

    render(<FrameworkManagementModal isOpen={true} onClose={vi.fn()} />);

    fireEvent.click(screen.getByTestId('tab-skills'));
    fireEvent.click(screen.getByTestId('add-new-skill-button'));

    fireEvent.change(screen.getByTestId('skill-code-input'), { target: { value: 'SKL-NEW' } });
    fireEvent.change(screen.getByTestId('skill-name-input'), { target: { value: 'New Skill' } });

    fireEvent.click(screen.getByTestId('skill-form-submit-btn'));

    expect(await screen.findByTestId('skill-form-error')).toHaveTextContent(
      "Mã skill 'SKL-NEW' đã tồn tại trong framework"
    );

    // Form remains open and inputs preserved
    expect(screen.getByTestId('skill-form-modal')).toBeInTheDocument();
    expect((screen.getByTestId('skill-code-input') as HTMLInputElement).value).toBe('SKL-NEW');
    expect((screen.getByTestId('skill-name-input') as HTMLInputElement).value).toBe('New Skill');
  });

  it('handles 400 VALIDATION_ERROR on skill create with field details', async () => {
    mocks.post.mockRejectedValueOnce({
      response: {
        status: 400,
        data: {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Dữ liệu request body không hợp lệ',
            details: [
              { path: 'code', message: 'Mã kỹ năng không hợp lệ', code: 'invalid_string' },
            ],
          },
        },
      },
    });

    render(<FrameworkManagementModal isOpen={true} onClose={vi.fn()} />);

    fireEvent.click(screen.getByTestId('tab-skills'));
    fireEvent.click(screen.getByTestId('add-new-skill-button'));

    fireEvent.change(screen.getByTestId('skill-code-input'), { target: { value: 'INVALID_CODE' } });
    fireEvent.change(screen.getByTestId('skill-name-input'), { target: { value: 'Valid Skill Name' } });

    fireEvent.click(screen.getByTestId('skill-form-submit-btn'));

    expect(await screen.findByTestId('skill-code-error')).toHaveTextContent(
      'Mã kỹ năng không hợp lệ'
    );
    expect(screen.getByTestId('skill-form-error')).toHaveTextContent(
      'Dữ liệu request body không hợp lệ'
    );
    expect(screen.getByTestId('skill-form-modal')).toBeInTheDocument();
  });

  it('requires confirmation dialog to disable/re-enable skill and calls PATCH API successfully', async () => {
    mocks.patch.mockResolvedValueOnce({
      data: {
        id: 'sk-ai-01',
        status: 'INACTIVE',
      },
    });

    render(<FrameworkManagementModal isOpen={true} onClose={vi.fn()} />);
    await screen.findByTestId('catalog-group-row-grp-ai');

    fireEvent.click(screen.getByTestId('tab-skills'));

    // Status is Active
    expect(screen.getByTestId('skills-tab-status-sk-ai-01')).toHaveTextContent('Active');

    // Click Disable
    fireEvent.click(screen.getByTestId('skill-tab-toggle-status-btn-sk-ai-01'));

    expect(screen.getByTestId('status-change-confirm-card')).toBeInTheDocument();
    expect(screen.getByTestId('status-change-confirm-title')).toHaveTextContent(
      'Confirm Disable Skill'
    );
    expect(screen.getByTestId('status-change-confirm-card')).toHaveTextContent(
      'preserving all historical assessment records'
    );

    // Confirm
    fireEvent.click(screen.getByTestId('confirm-status-change-btn'));

    await waitFor(() => {
      expect(mocks.patch).toHaveBeenCalledWith('/api/skill-dashboard/skills/sk-ai-01', {
        status: 'INACTIVE',
      });
    });

    expect(screen.queryByTestId('status-change-confirm-card')).not.toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByTestId('skills-tab-status-sk-ai-01')).toHaveTextContent('Inactive');
    });
  });

  it('does NOT change skill status when PATCH API returns error', async () => {
    mocks.patch.mockRejectedValueOnce({
      response: {
        status: 404,
        data: { error: { message: 'Route not found' } },
      },
    });

    render(<FrameworkManagementModal isOpen={true} onClose={vi.fn()} />);
    await screen.findByTestId('catalog-group-row-grp-ai');

    fireEvent.click(screen.getByTestId('tab-skills'));

    expect(screen.getByTestId('skills-tab-status-sk-ai-01')).toHaveTextContent('Active');

    fireEvent.click(screen.getByTestId('skill-tab-toggle-status-btn-sk-ai-01'));
    fireEvent.click(screen.getByTestId('confirm-status-change-btn'));

    await waitFor(() => {
      expect(mocks.patch).toHaveBeenCalledWith('/api/skill-dashboard/skills/sk-ai-01', {
        status: 'INACTIVE',
      });
    });

    // Confirmation closes, but status remains ACTIVE because API call failed
    expect(screen.queryByTestId('status-change-confirm-card')).not.toBeInTheDocument();
    expect(screen.getByTestId('skills-tab-status-sk-ai-01')).toHaveTextContent('Active');
  });
});

describe('SD-27: FrameworkManagementModal - Tab 3 Change History (Audit Trail) & Integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.get.mockResolvedValue({ data: [] });
  });

  it('opens Tab 3 (Change History) and calls GET /api/skill-dashboard/audit-logs', async () => {
    render(<FrameworkManagementModal isOpen={true} onClose={vi.fn()} />);

    fireEvent.click(screen.getByTestId('tab-change-history'));

    await waitFor(() => {
      expect(mocks.get).toHaveBeenCalledWith('/api/skill-dashboard/audit-logs');
    });
    expect(screen.getByTestId('tab-history-content')).toBeInTheDocument();
  });

  it('renders Empty State when audit log response is an empty list', async () => {
    mocks.get.mockResolvedValueOnce({ data: [] });

    render(<FrameworkManagementModal isOpen={true} onClose={vi.fn()} />);

    fireEvent.click(screen.getByTestId('tab-change-history'));

    expect(await screen.findByTestId('audit-history-empty')).toBeInTheDocument();
    expect(screen.getByText('No change history records found')).toBeInTheDocument();
  });

  it('renders Error State when audit log API fails (demonstrating SD-12 backend dependency)', async () => {
    mocks.get.mockImplementation(async (url: string) => {
      if (url.includes('audit-logs')) {
        throw {
          response: {
            status: 404,
            data: {
              error: {
                message: 'Endpoint /api/skill-dashboard/audit-logs not implemented',
              },
            },
          },
        };
      }
      return { data: [] };
    });

    render(<FrameworkManagementModal isOpen={true} onClose={vi.fn()} />);

    fireEvent.click(screen.getByTestId('tab-change-history'));

    expect(await screen.findByTestId('audit-history-error')).toBeInTheDocument();
    expect(screen.getByTestId('audit-history-error')).toHaveTextContent(
      'Endpoint /api/skill-dashboard/audit-logs not implemented'
    );
    expect(screen.getByTestId('audit-history-error')).toHaveTextContent(
      'Backend Audit History API (SD-12) may not yet be available'
    );

    // Does NOT display fake demo records as real history
    expect(screen.queryByTestId('audit-history-list')).not.toBeInTheDocument();
  });

  it('renders audit trail list with Timestamp, Changed By, Action, Target Entity, and Summary matching Reference Design', async () => {
    const mockAuditLogs = [
      {
        id: 'audit-1',
        entityType: 'GROUP' as const,
        entityId: 'GRP-AI',
        action: 'UPDATE',
        year: null,
        quarter: null,
        beforeData: { targetLevel: 3 },
        afterData: { targetLevel: 4 },
        changedBy: 'Demo Admin',
        changedAt: '2026-11-13T09:15:00.000Z',
      },
      {
        id: 'audit-2',
        entityType: 'SKILL' as const,
        entityId: 'SKL-AI-OLD',
        action: 'UPDATE',
        year: null,
        quarter: null,
        beforeData: { status: 'ACTIVE' },
        afterData: { status: 'INACTIVE' },
        changedBy: 'Demo PMO',
        changedAt: '2026-11-10T16:40:00.000Z',
      },
      {
        id: 'audit-3',
        entityType: 'PERIOD_LOCK' as const,
        entityId: '2026-Q1',
        action: 'LOCK',
        year: 2026,
        quarter: 'Q1' as const,
        beforeData: { isLocked: false },
        afterData: { isLocked: true },
        changedBy: 'Demo Admin',
        changedAt: '2026-04-02T17:00:00.000Z',
      },
    ];

    mocks.get.mockImplementation(async (url: string) => {
      if (url.includes('audit-logs')) {
        return { data: mockAuditLogs };
      }
      return { data: [] };
    });

    render(<FrameworkManagementModal isOpen={true} onClose={vi.fn()} />);

    fireEvent.click(screen.getByTestId('tab-change-history'));

    expect(await screen.findByTestId('audit-history-list')).toBeInTheDocument();

    // Check item 1: Target Level Update
    expect(screen.getByTestId('audit-log-title-audit-1')).toHaveTextContent(
      'Updated Target Level — GRP-AI'
    );
    expect(screen.getByTestId('audit-log-summary-audit-1')).toHaveTextContent(
      'Changed Target from 3 → 4'
    );
    expect(screen.getByTestId('audit-log-meta-audit-1')).toHaveTextContent('by Demo Admin');

    // Check item 2: Status Change
    expect(screen.getByTestId('audit-log-title-audit-2')).toHaveTextContent(
      'Changed Skill Status — SKL-AI-OLD'
    );
    expect(screen.getByTestId('audit-log-summary-audit-2')).toHaveTextContent(
      'Status: ACTIVE → INACTIVE'
    );
    expect(screen.getByTestId('audit-log-meta-audit-2')).toHaveTextContent('by Demo PMO');

    // Check item 3: Period Lock
    expect(screen.getByTestId('audit-log-title-audit-3')).toHaveTextContent(
      'Locked Assessment Period — 2026-Q1'
    );
    expect(screen.getByTestId('audit-log-summary-audit-3')).toHaveTextContent(
      'Period status: UNLOCKED → LOCKED'
    );
  });
});
