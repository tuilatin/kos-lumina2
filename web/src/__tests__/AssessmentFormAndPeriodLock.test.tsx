import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import AssessmentFormModal from '../components/skill-dashboard/AssessmentFormModal';
import PeriodLockBanner from '../components/skill-dashboard/PeriodLockBanner';
import type {
  CapabilityGroup,
  Skill,
  SkillAssessment,
} from '../types/skillDashboard';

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

const groups: CapabilityGroup[] = [
  {
    id: 'group-ai',
    frameworkId: 'framework',
    code: 'AI',
    name: 'Artificial Intelligence',
    description: null,
    targetLevel: 3,
    status: 'ACTIVE',
    displayOrder: 1,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'group-data',
    frameworkId: 'framework',
    code: 'DATA',
    name: 'Data Engineering',
    description: null,
    targetLevel: 3,
    status: 'ACTIVE',
    displayOrder: 2,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'group-inactive',
    frameworkId: 'framework',
    code: 'OLD',
    name: 'Inactive Group',
    description: null,
    targetLevel: null,
    status: 'INACTIVE',
    displayOrder: 3,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

const skills: Skill[] = [
  {
    id: 'skill-rag',
    groupId: 'group-ai',
    code: 'RAG',
    name: 'RAG Architecture',
    description: null,
    targetLevel: 3,
    status: 'ACTIVE',
    displayOrder: 1,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'skill-legacy',
    groupId: 'group-ai',
    code: 'OLD',
    name: 'Legacy Skill',
    description: null,
    targetLevel: null,
    status: 'INACTIVE',
    displayOrder: 2,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'skill-sql',
    groupId: 'group-data',
    code: 'SQL',
    name: 'SQL',
    description: null,
    targetLevel: 3,
    status: 'ACTIVE',
    displayOrder: 1,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'skill-cloud',
    groupId: 'group-ai',
    code: 'CLOUD',
    name: 'Cloud Deployment',
    description: null,
    targetLevel: 3,
    status: 'ACTIVE',
    displayOrder: 2,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

const employees = [
  { id: 'employee-active', fullName: 'Alex Nguyen', jobTitle: null, endDate: null },
  { id: 'employee-former', fullName: 'Former Employee', jobTitle: null, endDate: '2020-01-01' },
];

const assessment: SkillAssessment = {
  id: 'assessment-1',
  employeeId: 'employee-active',
  skillId: 'skill-rag',
  year: 2026,
  quarter: 'Q2',
  level: 3,
  note: 'Assessment note',
  assessedBy: 'admin',
  assessedAt: '2026-06-01T00:00:00.000Z',
  createdAt: '2026-06-01T00:00:00.000Z',
  updatedAt: '2026-06-01T00:00:00.000Z',
};

function renderCreateForm(
  isLocked = false,
  launch: { initialYear?: number; initialQuarter?: 'Q1' | 'Q2' | 'Q3' | 'Q4'; initialGroupId?: string; initialSkillId?: string } = {},
) {
  return render(
    <AssessmentFormModal
      isOpen
      onClose={vi.fn()}
      mode="create"
      groups={groups}
      skills={skills}
      employees={employees}
      isLocked={isLocked}
      yearOptions={[2025, 2026, 2027]}
      {...launch}
    />,
  );
}

function selectPeriod() {
  fireEvent.change(screen.getByLabelText('Assessment Year *'), { target: { value: '2026' } });
  fireEvent.change(screen.getByLabelText('Assessment Quarter *'), { target: { value: 'Q2' } });
}

async function fillCreateForm() {
  selectPeriod();
  await waitFor(() => expect(screen.getByLabelText('Employee *')).toBeEnabled());
  fireEvent.change(screen.getByLabelText('Employee *'), { target: { value: 'employee-active' } });
  await waitFor(() => expect(screen.getByLabelText('Capability Group *')).toBeEnabled());
  fireEvent.change(screen.getByLabelText('Capability Group *'), { target: { value: 'group-ai' } });
  await waitFor(() => expect(screen.getByLabelText('Skill in Group *')).toBeEnabled());
  await waitFor(() => expect(screen.getByRole('button', { name: 'Save Assessment' })).toBeEnabled());
  fireEvent.change(screen.getByLabelText('Skill in Group *'), { target: { value: 'skill-rag' } });
  fireEvent.click(screen.getByRole('button', { name: '3 - Proficient' }));
  fireEvent.change(screen.getByLabelText('Assessment Note'), { target: { value: 'Ready for review' } });
}

describe('SD-29: PeriodLockBanner', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows the open state and waits for confirmation before locking', async () => {
    mocks.post.mockResolvedValue({
      data: { year: 2026, quarter: 'Q2', isLocked: true, lockedAt: '2026-06-30T12:00:00.000Z', lockedBy: 'Admin' },
    });
    render(
      <PeriodLockBanner
        year={2026}
        quarter="Q2"
        isLocked={false}
        canLock
        canUnlock
        onNewAssessment={vi.fn()}
        onEditAssessment={vi.fn()}
      />,
    );

    expect(screen.getByText('Period Open')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Lock Period' }));
    expect(screen.getByTestId('period-lock-confirm-modal')).toHaveTextContent(
      'Are you sure you want to lock Q2 2026? New assessments and edits will be blocked until unlocked.',
    );
    expect(mocks.post).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Confirm Lock' }));
    await waitFor(() => expect(mocks.post).toHaveBeenCalledWith(
      '/api/skill-dashboard/periods/2026/Q2/lock',
      {},
      { skipErrorToast: true },
    ));
  });

  it('shows lock details, disables create/edit actions, and confirms unlocking', async () => {
    mocks.post.mockResolvedValue({
      data: { year: 2026, quarter: 'Q2', isLocked: false, lockedAt: null, lockedBy: null },
    });
    render(
      <PeriodLockBanner
        year={2026}
        quarter="Q2"
        isLocked
        lockedBy="Admin"
        lockedAt="2026-06-30T12:00:00.000Z"
        canLock
        canUnlock
        onNewAssessment={vi.fn()}
        onEditAssessment={vi.fn()}
      />,
    );

    expect(screen.getByText('Period Locked')).toBeInTheDocument();
    expect(screen.getByText(/Locked by Admin on/)).toBeInTheDocument();
    expect(screen.getByText(/This assessment period \(Q2 2026\) is locked/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /New Assessment unavailable/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Edit Assessment unavailable/ })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Unlock Period' }));
    expect(screen.getByTestId('period-lock-confirm-modal')).toHaveTextContent(
      'Are you sure you want to unlock Q2 2026? Assessments in this period will become editable again.',
    );
    expect(mocks.post).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Unlock' }));
    await waitFor(() => expect(mocks.post).toHaveBeenCalledWith(
      '/api/skill-dashboard/periods/2026/Q2/unlock',
      {},
      { skipErrorToast: true },
    ));
  });

  it('does not offer unlock to a user without unlock permission', () => {
    render(
      <PeriodLockBanner
        year={2026}
        quarter="Q2"
        isLocked
        canLock
        canUnlock={false}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Unlock Period' })).not.toBeInTheDocument();
  });
});

describe('SD-28: AssessmentFormModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.get.mockImplementation((url: string) => {
      if (url === '/api/skill-dashboard/employees/group-memberships') {
        return Promise.resolve({
          data: [{ employeeId: 'employee-active', groupIds: ['group-ai', 'group-data'] }],
        });
      }
      if (url === '/api/skill-dashboard/assessments') {
        return Promise.resolve({ data: [] });
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });
  });

  it('requires a year and quarter and employee before enabling cascading fields', async () => {
    renderCreateForm();
    expect(screen.getByRole('dialog')).toHaveClass('justify-end');
    expect(screen.getByLabelText('Employee *')).toBeDisabled();
    expect(screen.getByLabelText('Skill in Group *')).toBeDisabled();
    expect(screen.getByText(/Select an assessment year and quarter/)).toBeInTheDocument();
    selectPeriod();
    await waitFor(() => expect(screen.getByLabelText('Employee *')).toBeEnabled());
    expect(screen.getByLabelText('Capability Group *')).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Employee *'), { target: { value: 'employee-active' } });
    await waitFor(() => expect(screen.getByLabelText('Capability Group *')).toBeEnabled());
  });

  it('filters groups by employee, filters active skills, and resets skill when the group changes', async () => {
    renderCreateForm();
    selectPeriod();
    await waitFor(() => expect(screen.getByLabelText('Employee *')).toBeEnabled());
    fireEvent.change(screen.getByLabelText('Employee *'), { target: { value: 'employee-active' } });

    const groupSelect = screen.getByLabelText('Capability Group *');
    await waitFor(() => expect(groupSelect).toBeEnabled());
    expect(groupSelect).toHaveTextContent('Artificial Intelligence');
    expect(groupSelect).toHaveTextContent('Data Engineering');
    expect(groupSelect).not.toHaveTextContent('Inactive Group');
    const skillSelect = screen.getByLabelText('Skill in Group *');
    expect(skillSelect).toBeDisabled();
    expect(skillSelect).toHaveTextContent('Select a capability group first');

    fireEvent.change(groupSelect, { target: { value: 'group-ai' } });
    await waitFor(() => expect(skillSelect).toBeEnabled());
    expect(skillSelect).toBeEnabled();
    expect(skillSelect).toHaveTextContent('RAG Architecture');
    expect(skillSelect).not.toHaveTextContent('Legacy Skill');
    fireEvent.change(skillSelect, { target: { value: 'skill-rag' } });
    expect(skillSelect).toHaveValue('skill-rag');

    fireEvent.change(groupSelect, { target: { value: 'group-data' } });
    expect(skillSelect).toHaveValue('');
    expect(skillSelect).toHaveTextContent('SQL');
    expect(skillSelect).not.toHaveTextContent('RAG Architecture');
  });

  it('only offers the selected employee’s groups and hides skills already assessed in the selected period', async () => {
    mocks.get.mockImplementation((url: string) => {
      if (url === '/api/skill-dashboard/employees/group-memberships') {
        return Promise.resolve({
          data: [{ employeeId: 'employee-active', groupIds: ['group-ai'] }],
        });
      }
      if (url === '/api/skill-dashboard/assessments') {
        return Promise.resolve({ data: [{ skillId: 'skill-rag' }] });
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });
    renderCreateForm(false, {
      initialYear: 2026,
      initialQuarter: 'Q2',
      initialGroupId: 'group-ai',
      initialSkillId: 'skill-rag',
    });
    await waitFor(() => expect(screen.getByLabelText('Employee *')).toBeEnabled());
    fireEvent.change(screen.getByLabelText('Employee *'), { target: { value: 'employee-active' } });

    const groupSelect = screen.getByLabelText('Capability Group *');
    await waitFor(() => expect(groupSelect).toBeEnabled());
    expect(groupSelect).toHaveTextContent('Artificial Intelligence');
    expect(groupSelect).not.toHaveTextContent('Data Engineering');
    expect(groupSelect).toHaveValue('group-ai');
    fireEvent.change(groupSelect, { target: { value: 'group-ai' } });

    const skillSelect = screen.getByLabelText('Skill in Group *');
    await waitFor(() => expect(skillSelect).toBeEnabled());
    expect(skillSelect).not.toHaveTextContent('RAG Architecture');
    expect(skillSelect).toHaveValue('');
    expect(skillSelect).toHaveTextContent('Cloud Deployment');
    expect(mocks.get).toHaveBeenCalledWith('/api/skill-dashboard/assessments', {
      params: { year: 2026, quarter: 'Q2', employeeId: 'employee-active' },
    });
  });

  it('restricts Employee dropdown to members of initialGroupId when restrictEmployeesToInitialGroup is enabled', async () => {
    mocks.get.mockImplementation((url: string) => {
      if (url === '/api/skill-dashboard/employees/group-memberships') {
        return Promise.resolve({
          data: [
            { employeeId: 'employee-active', groupIds: ['group-ai'] },
            { employeeId: 'employee-other', groupIds: ['group-data'] },
          ],
        });
      }
      if (url === '/api/skill-dashboard/assessments') {
        return Promise.resolve({ data: [] });
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });

    render(
      <AssessmentFormModal
        isOpen
        onClose={vi.fn()}
        mode="create"
        groups={groups}
        skills={skills}
        employees={[
          ...employees,
          { id: 'employee-other', fullName: 'Other Group Member', jobTitle: 'Data Engineer', endDate: null },
        ]}
        isLocked={false}
        initialYear={2026}
        initialQuarter="Q2"
        initialGroupId="group-ai"
        restrictEmployeesToInitialGroup
      />,
    );

    const employeeSelect = screen.getByLabelText('Employee *');
    await waitFor(() => expect(employeeSelect).toBeEnabled());
    expect(employeeSelect).toHaveTextContent('Alex Nguyen');
    expect(employeeSelect).not.toHaveTextContent('Other Group Member');
  });

  it('shows required-field and note-length validation errors', async () => {
    renderCreateForm();
    selectPeriod();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save Assessment' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Save Assessment' }));
    expect(screen.getByTestId('assessment-validation-error')).toHaveTextContent('Employee is required.');

    await fillCreateForm();
    fireEvent.change(screen.getByLabelText('Assessment Note'), { target: { value: 'x'.repeat(2001) } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Assessment' }));
    expect(screen.getByTestId('assessment-validation-error')).toHaveTextContent('must not exceed 2000 characters');
    expect(screen.getByText('2001 / 2000')).toBeInTheDocument();
  });

  it('validates missing skill and proficiency level', async () => {
    renderCreateForm();
    selectPeriod();
    await waitFor(() => expect(screen.getByLabelText('Employee *')).toBeEnabled());
    fireEvent.change(screen.getByLabelText('Employee *'), { target: { value: 'employee-active' } });
    await waitFor(() => expect(screen.getByLabelText('Capability Group *')).toBeEnabled());
    fireEvent.change(screen.getByLabelText('Capability Group *'), { target: { value: 'group-ai' } });
    await waitFor(() => expect(screen.getByLabelText('Skill in Group *')).toBeEnabled());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save Assessment' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Save Assessment' }));
    expect(screen.getByTestId('assessment-validation-error')).toHaveTextContent('active skill');

    fireEvent.change(screen.getByLabelText('Skill in Group *'), { target: { value: 'skill-rag' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Assessment' }));
    expect(screen.getByTestId('assessment-validation-error')).toHaveTextContent('Proficiency level must be an integer');
  });

  it('uses the standard reference names and matching text colors for all levels', () => {
    renderCreateForm();

    const levels = [
      ['0 - Unaware', 'text-gray-700'],
      ['1 - Beginner', 'text-orange-700'],
      ['2 - Capable', 'text-amber-800'],
      ['3 - Proficient', 'text-blue-700'],
      ['4 - Master', 'text-emerald-700'],
      ['5 - Cross-team Ref', 'text-indigo-700'],
    ];

    for (const [name, color] of levels) {
      expect(screen.getByRole('button', { name })).toHaveClass(color);
    }
  });

  it('shows saving and saved states, submitting only after explicit confirmation', async () => {
    let resolveSave: ((value: { data: SkillAssessment }) => void) | undefined;
    mocks.post.mockImplementation(() => new Promise((resolve) => { resolveSave = resolve; }));
    renderCreateForm();
    await fillCreateForm();

    fireEvent.click(screen.getByRole('button', { name: 'Save Assessment' }));
    expect(mocks.post).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Confirm Skill Assessment' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Save' }));
    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: 'Saving...' })).toHaveLength(2);
      screen.getAllByRole('button', { name: 'Saving...' }).forEach((button) => {
        expect(button).toBeDisabled();
      });
    });

    resolveSave?.({ data: assessment });
    expect(await screen.findByRole('status')).toHaveTextContent('Assessment saved successfully');
  });

  it('preserves every entered field when create submission fails', async () => {
    mocks.post.mockRejectedValue({ response: { data: { error: { message: 'Duplicate assessment record.' } } } });
    renderCreateForm();
    await fillCreateForm();
    fireEvent.click(screen.getByRole('button', { name: 'Save Assessment' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Save' }));

    expect(await screen.findByTestId('assessment-submit-error')).toHaveTextContent('Duplicate assessment record.');
    expect(screen.getByLabelText('Assessment Year *')).toHaveValue('2026');
    expect(screen.getByLabelText('Assessment Quarter *')).toHaveValue('Q2');
    expect(screen.getByLabelText('Capability Group *')).toHaveValue('group-ai');
    expect(screen.getByLabelText('Skill in Group *')).toHaveValue('skill-rag');
    expect(screen.getByLabelText('Employee *')).toHaveValue('employee-active');
    expect(screen.getByRole('button', { name: '3 - Proficient' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('Assessment Note')).toHaveValue('Ready for review');
    expect(screen.getByTestId('assessment-save-confirmation')).toBeInTheDocument();
  });

  it('keeps fixed year/quarter and user-edited level/note when update fails', async () => {
    mocks.patch.mockRejectedValue(new Error('Network connection interrupted.'));
    render(
      <AssessmentFormModal
        isOpen
        onClose={vi.fn()}
        mode="edit"
        assessment={assessment}
        groups={groups}
        skills={skills}
        employees={employees}
        isLocked={false}
      />,
    );

    expect(screen.getByLabelText('Assessment Year *')).toBeDisabled();
    expect(screen.getByLabelText('Assessment Quarter *')).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: '4 - Master' }));
    fireEvent.change(screen.getByLabelText('Assessment Note'), { target: { value: 'Updated note' } });
    fireEvent.click(screen.getByRole('button', { name: 'Update Assessment' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Save' }));

    expect(await screen.findByTestId('assessment-submit-error')).toHaveTextContent('Network connection interrupted.');
    expect(screen.getByLabelText('Assessment Year *')).toHaveValue('2026');
    expect(screen.getByLabelText('Assessment Quarter *')).toHaveValue('Q2');
    expect(screen.getByLabelText('Employee *')).toHaveValue('employee-active');
    expect(screen.getByRole('button', { name: '4 - Master' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('Assessment Note')).toHaveValue('Updated note');
    expect(mocks.patch).toHaveBeenCalledWith(
      '/api/skill-dashboard/assessments/assessment-1',
      { level: 4, note: 'Updated note' },
      { skipErrorToast: true },
    );
  });

  it('disables the form and submit action for a locked period', () => {
    renderCreateForm(true);
    selectPeriod();
    expect(screen.getByText(/This assessment period \(Q2 2026\) is locked/)).toBeInTheDocument();
    expect(screen.getByLabelText('Employee *')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Save Assessment' })).toBeDisabled();
  });
});
