import { useState, useEffect, useMemo } from 'react';
import { ArrowUp, Plus, AlertTriangle, X, Check } from 'lucide-react';
import api from '../../lib/api';
import type {
  CapabilityGroup,
  CapabilityGroupSummary,
  Skill,
  SkillDashboardStatus,
  SkillDashboardQuarter,
} from '../../types/skillDashboard';
import { formatSkillLevel } from '../../utils/skillDashboardFormat';

export interface CatalogSkillItem extends Skill {
  historicalNote?: string;
  isHighlightedLink?: boolean;
}

export interface CatalogGroupItem {
  id: string;
  frameworkId: string;
  code: string;
  name: string;
  description: string | null;
  targetLevel: number | null;
  status: SkillDashboardStatus;
  displayOrder: number;
  skillsSummaryLabel?: string;
  skills: CatalogSkillItem[];
}

export type SkillAuditEntityType = 'FRAMEWORK' | 'GROUP' | 'SKILL' | 'ASSESSMENT' | 'PERIOD_LOCK';
export type SkillAuditAction = 'CREATE' | 'UPDATE' | 'DELETE' | 'LOCK' | 'UNLOCK' | string;

export interface SkillAuditLogEntry {
  id: string;
  entityType: SkillAuditEntityType;
  entityId: string;
  action: SkillAuditAction;
  year: number | null;
  quarter: SkillDashboardQuarter | null;
  beforeData: Record<string, any> | null;
  afterData: Record<string, any> | null;
  changedBy: string;
  changedAt: string;
}

export interface FrameworkManagementModalProps {
  isOpen: boolean;
  onClose: () => void;
  groups?: CapabilityGroupSummary[];
  initialSelectedGroupId?: string | null;
  initialEditGroup?: CapabilityGroupSummary | null;
  onAddGroupClick?: () => void;
  onEditGroupClick?: (group: CatalogGroupItem) => void;
  onAddSkillClick?: (groupId: string) => void;
  onEditSkillClick?: (skill: CatalogSkillItem, groupId: string) => void;
}

interface PendingStatusChange {
  entityType: 'GROUP' | 'SKILL';
  groupId: string;
  skillId?: string;
  name: string;
  code: string;
  currentStatus: SkillDashboardStatus;
  nextStatus: SkillDashboardStatus;
}

interface TargetLevelOption {
  value: number | null;
  label: string;
  testId: string;
  border: string;
  bg: string;
  text: string;
  selectedBg: string;
  selectedText: string;
}

const TARGET_LEVEL_OPTIONS: TargetLevelOption[] = [
  {
    value: null,
    label: 'Auto',
    testId: 'auto',
    border: 'border-gray-200',
    bg: 'bg-gray-50/70',
    text: 'text-gray-500',
    selectedBg: 'bg-indigo-50/70',
    selectedText: 'text-indigo-700',
  },
  {
    value: 0,
    label: '0.0',
    testId: '0.0',
    border: 'border-gray-300',
    bg: 'bg-gray-100/60',
    text: 'text-gray-600',
    selectedBg: 'bg-gray-100',
    selectedText: 'text-gray-800',
  },
  {
    value: 1,
    label: '1.0',
    testId: '1.0',
    border: 'border-orange-200',
    bg: 'bg-orange-50/60',
    text: 'text-orange-700',
    selectedBg: 'bg-orange-50',
    selectedText: 'text-orange-800',
  },
  {
    value: 2,
    label: '2.0',
    testId: '2.0',
    border: 'border-amber-200',
    bg: 'bg-amber-50/60',
    text: 'text-amber-700',
    selectedBg: 'bg-amber-50',
    selectedText: 'text-amber-800',
  },
  {
    value: 3,
    label: '3.0',
    testId: '3.0',
    border: 'border-blue-200',
    bg: 'bg-blue-50/60',
    text: 'text-blue-700',
    selectedBg: 'bg-blue-50',
    selectedText: 'text-blue-800',
  },
  {
    value: 4,
    label: '4.0',
    testId: '4.0',
    border: 'border-emerald-200',
    bg: 'bg-emerald-50/60',
    text: 'text-emerald-700',
    selectedBg: 'bg-emerald-50',
    selectedText: 'text-emerald-800',
  },
  {
    value: 5,
    label: '5.0',
    testId: '5.0',
    border: 'border-purple-200',
    bg: 'bg-purple-50/60',
    text: 'text-purple-700',
    selectedBg: 'bg-purple-50',
    selectedText: 'text-purple-800',
  },
];

const SKILL_TARGET_LEVEL_OPTIONS: TargetLevelOption[] = [
  {
    value: null,
    label: 'None',
    testId: 'none',
    border: 'border-gray-200',
    bg: 'bg-gray-50/70',
    text: 'text-gray-500',
    selectedBg: 'bg-indigo-50/70',
    selectedText: 'text-indigo-700',
  },
  {
    value: 0,
    label: '0.0',
    testId: '0.0',
    border: 'border-gray-300',
    bg: 'bg-gray-100/60',
    text: 'text-gray-600',
    selectedBg: 'bg-gray-100',
    selectedText: 'text-gray-800',
  },
  {
    value: 1,
    label: '1.0',
    testId: '1.0',
    border: 'border-orange-200',
    bg: 'bg-orange-50/60',
    text: 'text-orange-700',
    selectedBg: 'bg-orange-50',
    selectedText: 'text-orange-800',
  },
  {
    value: 2,
    label: '2.0',
    testId: '2.0',
    border: 'border-amber-200',
    bg: 'bg-amber-50/60',
    text: 'text-amber-700',
    selectedBg: 'bg-amber-50',
    selectedText: 'text-amber-800',
  },
  {
    value: 3,
    label: '3.0',
    testId: '3.0',
    border: 'border-blue-200',
    bg: 'bg-blue-50/60',
    text: 'text-blue-700',
    selectedBg: 'bg-blue-50',
    selectedText: 'text-blue-800',
  },
  {
    value: 4,
    label: '4.0',
    testId: '4.0',
    border: 'border-emerald-200',
    bg: 'bg-emerald-50/60',
    text: 'text-emerald-700',
    selectedBg: 'bg-emerald-50',
    selectedText: 'text-emerald-800',
  },
  {
    value: 5,
    label: '5.0',
    testId: '5.0',
    border: 'border-purple-200',
    bg: 'bg-purple-50/60',
    text: 'text-purple-700',
    selectedBg: 'bg-purple-50',
    selectedText: 'text-purple-800',
  },
];

const getTargetLevelDisplay = (level: number | null): string => {
  if (level === null) return 'Auto';
  return `${level.toFixed(1)}`;
};

const getSkillTargetLevelDisplay = (level: number | null): string => {
  if (level === null) return 'None';
  return `${level.toFixed(1)}`;
};

const formatAuditTimestamp = (isoString: string): string => {
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return isoString;
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const yyyy = d.getFullYear();
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return `${mm}/${dd}/${yyyy} ${hh}:${min}`;
  } catch {
    return isoString;
  }
};

const getAuditBorderColor = (action: string) => {
  const upper = (action || '').toUpperCase();
  if (upper.includes('UPDATE')) return 'border-l-blue-500';
  if (upper.includes('INACTIVE') || upper.includes('STATUS') || upper.includes('DELETE'))
    return 'border-l-amber-500';
  if (upper.includes('LOCK') || upper.includes('CREATE')) return 'border-l-emerald-500';
  return 'border-l-indigo-500';
};

const getAuditTitle = (log: SkillAuditLogEntry) => {
  if (
    log.action === 'UPDATE' &&
    log.beforeData?.targetLevel !== undefined &&
    log.afterData?.targetLevel !== undefined
  ) {
    return `Updated Target Level — ${log.entityId}`;
  }
  if (
    log.action === 'UPDATE' &&
    log.beforeData?.status !== undefined &&
    log.afterData?.status !== undefined
  ) {
    return `Changed ${log.entityType === 'SKILL' ? 'Skill' : 'Group'} Status — ${log.entityId}`;
  }
  if (log.action === 'LOCK' || (log.action === 'UPDATE' && log.afterData?.isLocked)) {
    return `Locked Assessment Period — ${log.year ? `${log.year}-${log.quarter}` : log.entityId}`;
  }
  return `${log.action} ${log.entityType} — ${log.entityId}`;
};

const getAuditSummary = (log: SkillAuditLogEntry) => {
  if (log.beforeData && log.afterData) {
    const changes: string[] = [];
    if (
      log.beforeData.targetLevel !== undefined &&
      log.afterData.targetLevel !== undefined
    ) {
      changes.push(
        `Changed Target from ${log.beforeData.targetLevel ?? 'None'} → ${log.afterData.targetLevel ?? 'None'
        }`
      );
    }
    if (log.beforeData.status !== undefined && log.afterData.status !== undefined) {
      changes.push(`Status: ${log.beforeData.status} → ${log.afterData.status}`);
    }
    if (log.beforeData.isLocked !== undefined && log.afterData.isLocked !== undefined) {
      changes.push(
        `Period status: ${log.beforeData.isLocked ? 'LOCKED' : 'UNLOCKED'} → ${log.afterData.isLocked ? 'LOCKED' : 'UNLOCKED'
        }`
      );
    }
    if (changes.length > 0) return changes.join(' • ');
  }
  return `Action ${log.action} performed on ${log.entityType} ${log.entityId}`;
};

export default function FrameworkManagementModal({
  isOpen,
  onClose,
  initialSelectedGroupId = 'grp-ai',
  initialEditGroup = null,
  onAddGroupClick,
  onEditGroupClick,
  onAddSkillClick,
  onEditSkillClick,
}: FrameworkManagementModalProps) {
  // Tabs: 'groups' = Tab 1 (Capability Groups), 'skills' = Tab 2 (Skills), 'history' = Tab 3 (Change History)
  const [activeTab, setActiveTab] = useState<'groups' | 'skills' | 'history'>('groups');

  const [catalogGroups, setCatalogGroups] = useState<CatalogGroupItem[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [pendingStatusChange, setPendingStatusChange] = useState<PendingStatusChange | null>(null);
  const activeCatalogGroupId = selectedGroupId ?? initialSelectedGroupId ?? 'grp-ai';

  // Filter for Tab 2 (Skills): empty string '' represents --All-- (default)
  const [skillGroupFilter, setSkillGroupFilter] = useState<string>('');

  // State for Capability Group Create / Edit Form
  const [isGroupFormOpen, setIsGroupFormOpen] = useState<boolean>(false);
  const [editingGroup, setEditingGroup] = useState<CatalogGroupItem | null>(null);
  const [formCode, setFormCode] = useState<string>('');
  const [formName, setFormName] = useState<string>('');
  const [formDescription, setFormDescription] = useState<string>('');
  const [formTargetLevel, setFormTargetLevel] = useState<number | null>(null);
  const [formDisplayOrder, setFormDisplayOrder] = useState<string>('0');
  const [formStatus, setFormStatus] = useState<SkillDashboardStatus>('ACTIVE');
  const [formFieldErrors, setFormFieldErrors] = useState<Record<string, string>>({});
  const [formGeneralError, setFormGeneralError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // State for Skill Create / Edit Form
  const [isSkillFormOpen, setIsSkillFormOpen] = useState<boolean>(false);
  const [editingSkill, setEditingSkill] = useState<CatalogSkillItem | null>(null);
  const [formSkillGroupId, setFormSkillGroupId] = useState<string>('');
  const [formSkillCode, setFormSkillCode] = useState<string>('');
  const [formSkillName, setFormSkillName] = useState<string>('');
  const [formSkillDescription, setFormSkillDescription] = useState<string>('');
  const [formSkillTargetLevel, setFormSkillTargetLevel] = useState<number | null>(null);
  const [formSkillDisplayOrder, setFormSkillDisplayOrder] = useState<string>('0');
  const [formSkillStatus, setFormSkillStatus] = useState<SkillDashboardStatus>('ACTIVE');
  const [skillFieldErrors, setSkillFieldErrors] = useState<Record<string, string>>({});
  const [skillGeneralError, setSkillGeneralError] = useState<string | null>(null);
  const [isSkillSubmitting, setIsSkillSubmitting] = useState<boolean>(false);

  // State for Change History (Audit Trail)
  const [auditLogs, setAuditLogs] = useState<SkillAuditLogEntry[]>([]);
  const [isAuditLoading, setIsAuditLoading] = useState<boolean>(false);
  const [auditError, setAuditError] = useState<string | null>(null);

  // Connect group list with GET /api/skill-dashboard/groups
  useEffect(() => {
    if (!isOpen) return;

    let isSubscribed = true;
    const fetchGroups = async () => {
      try {
        const res = await api.get<Array<CapabilityGroup & { skills?: CatalogSkillItem[] }>>('/api/skill-dashboard/groups');
        if (isSubscribed && res?.data && Array.isArray(res.data)) {
          setCatalogGroups((prev) => {
            return res.data.map((g) => {
              const existing = prev.find((p) => p.id === g.id);
              const skills = Array.isArray(g.skills) ? g.skills : (existing?.skills ?? []);
              const activeCount = skills.filter((s) => s.status === 'ACTIVE').length;
              const inactiveCount = skills.filter((s) => s.status === 'INACTIVE').length;
              const skillsSummaryLabel =
                skills.length === 0
                  ? '0'
                  : inactiveCount > 0
                    ? `${activeCount} active / ${inactiveCount} inactive`
                    : `${activeCount}`;
              return {
                id: g.id,
                frameworkId: g.frameworkId || 'fw-lumina-v1',
                code: g.code,
                name: g.name,
                description: g.description ?? null,
                targetLevel: g.targetLevel ?? null,
                status: g.status,
                displayOrder: g.displayOrder ?? 0,
                skillsSummaryLabel,
                skills,
              };
            });
          });
        }
      } catch {
        if (isSubscribed) {
          setCatalogGroups([]);
        }
      }
    };

    void fetchGroups();
    return () => {
      isSubscribed = false;
    };
  }, [isOpen]);

  // Fetch Change History logs when Tab 3 is opened
  useEffect(() => {
    if (!isOpen || activeTab !== 'history') return;

    let isSubscribed = true;
    const fetchAuditLogs = async () => {
      setIsAuditLoading(true);
      setAuditError(null);
      try {
        const res = await api.get<SkillAuditLogEntry[]>('/api/skill-dashboard/audit-logs');
        if (isSubscribed) {
          if (res?.data && Array.isArray(res.data)) {
            setAuditLogs(res.data);
          } else {
            setAuditLogs([]);
          }
        }
      } catch (err: any) {
        if (isSubscribed) {
          const msg =
            err?.response?.data?.error?.message ||
            err?.message ||
            'Failed to load change history.';
          setAuditError(msg);
        }
      } finally {
        if (isSubscribed) {
          setIsAuditLoading(false);
        }
      }
    };

    void fetchAuditLogs();
    return () => {
      isSubscribed = false;
    };
  }, [isOpen, activeTab]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isGroupFormOpen) {
          handleCloseGroupForm();
        } else if (isSkillFormOpen) {
          handleCloseSkillForm();
        } else if (pendingStatusChange) {
          setPendingStatusChange(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, isGroupFormOpen, isSkillFormOpen, pendingStatusChange]);

  const handleOpenAddGroup = () => {
    setEditingGroup(null);
    setFormCode('');
    setFormName('');
    setFormDescription('');
    setFormTargetLevel(null);
    const maxOrder = catalogGroups.reduce((max, g) => Math.max(max, g.displayOrder), 0);
    setFormDisplayOrder(String(maxOrder + 1));
    setFormStatus('ACTIVE');
    setFormFieldErrors({});
    setFormGeneralError(null);
    setIsGroupFormOpen(true);
    onAddGroupClick?.();
  };

  const handleOpenEditGroup = (group: CatalogGroupItem) => {
    setEditingGroup(group);
    setFormCode(group.code);
    setFormName(group.name);
    setFormDescription(group.description || '');
    setFormTargetLevel(group.targetLevel ?? null);
    setFormDisplayOrder(String(group.displayOrder));
    setFormStatus(group.status);
    setFormFieldErrors({});
    setFormGeneralError(null);
    setIsGroupFormOpen(true);
    onEditGroupClick?.(group);
  };

  useEffect(() => {
    if (!isOpen || !initialEditGroup) return;
    setEditingGroup({
      id: initialEditGroup.id,
      frameworkId: initialEditGroup.frameworkId,
      code: initialEditGroup.code,
      name: initialEditGroup.name,
      description: initialEditGroup.description ?? null,
      targetLevel: initialEditGroup.targetLevel ?? null,
      status: initialEditGroup.status,
      displayOrder: initialEditGroup.displayOrder ?? 0,
      skills: [],
    });
    setFormCode(initialEditGroup.code);
    setFormName(initialEditGroup.name);
    setFormDescription(initialEditGroup.description || '');
    setFormTargetLevel(initialEditGroup.targetLevel ?? null);
    setFormDisplayOrder(String(initialEditGroup.displayOrder ?? 0));
    setFormStatus(initialEditGroup.status);
    setFormFieldErrors({});
    setFormGeneralError(null);
    setIsGroupFormOpen(true);
  }, [isOpen, initialEditGroup]);

  const handleCloseGroupForm = () => {
    setIsGroupFormOpen(false);
    setEditingGroup(null);
    setFormFieldErrors({});
    setFormGeneralError(null);
    if (initialEditGroup) {
      onClose();
    }
  };

  const handleOpenAddSkill = (defaultGroupId?: string) => {
    const availableGroups =
      sortedGroups.length > 0 ? sortedGroups : catalogGroups;
    const targetGroupId =
      defaultGroupId ||
      selectedGroup?.id ||
      availableGroups.find((g) => g.id === activeCatalogGroupId)?.id ||
      availableGroups.find((g) => g.id === 'grp-ai')?.id ||
      availableGroups[0]?.id ||
      'grp-ai';
    setEditingSkill(null);
    setFormSkillGroupId(targetGroupId);
    setFormSkillCode('');
    setFormSkillName('');
    setFormSkillDescription('');
    setFormSkillTargetLevel(null);
    const parentGroup = catalogGroups.find((g) => g.id === targetGroupId);
    const maxOrder = parentGroup
      ? parentGroup.skills.reduce((max, s) => Math.max(max, s.displayOrder), 0)
      : 0;
    setFormSkillDisplayOrder(String(maxOrder + 1));
    setFormSkillStatus('ACTIVE');
    setSkillFieldErrors({});
    setSkillGeneralError(null);
    setIsSkillFormOpen(true);
    onAddSkillClick?.(targetGroupId);
  };

  const handleOpenEditSkill = (skill: CatalogSkillItem, groupId: string) => {
    setEditingSkill(skill);
    setFormSkillGroupId(groupId);
    setFormSkillCode(skill.code);
    setFormSkillName(skill.name);
    setFormSkillDescription(skill.description || '');
    setFormSkillTargetLevel(skill.targetLevel ?? null);
    setFormSkillDisplayOrder(String(skill.displayOrder));
    setFormSkillStatus(skill.status);
    setSkillFieldErrors({});
    setSkillGeneralError(null);
    setIsSkillFormOpen(true);
    onEditSkillClick?.(skill, groupId);
  };

  const handleCloseSkillForm = () => {
    setIsSkillFormOpen(false);
    setEditingSkill(null);
    setSkillFieldErrors({});
    setSkillGeneralError(null);
  };

  const handleGroupFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors: Record<string, string> = {};
    const trimmedCode = formCode.trim().toUpperCase();
    const trimmedName = formName.trim();

    if (!trimmedCode) {
      errors.code = 'Group Code is required';
    } else if (trimmedCode.length > 50) {
      errors.code = 'Group Code must not exceed 50 characters';
    }

    if (!trimmedName) {
      errors.name = 'Group Name is required';
    } else if (trimmedName.length > 150) {
      errors.name = 'Group Name must not exceed 150 characters';
    }

    if (formTargetLevel !== null) {
      if (!Number.isInteger(formTargetLevel) || formTargetLevel < 0 || formTargetLevel > 5) {
        errors.targetLevel = 'Target Level must be an integer between 0 and 5, or Auto (per API contract SD-03).';
      }
    }

    const orderNum = Number(formDisplayOrder);
    if (formDisplayOrder === '' || isNaN(orderNum) || !Number.isInteger(orderNum) || orderNum < 0) {
      errors.displayOrder = 'Display Order must be a non-negative integer';
    }

    if (formDescription && formDescription.length > 500) {
      errors.description = 'Description must not exceed 500 characters';
    }

    setFormFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setIsSubmitting(true);
    setFormGeneralError(null);

    try {
      if (editingGroup) {
        const patchPayload = {
          code: trimmedCode,
          name: trimmedName,
          description: formDescription.trim() || null,
          targetLevel: formTargetLevel,
          displayOrder: Number(formDisplayOrder),
          status: formStatus,
        };

        const res = await api.patch<CapabilityGroup>(
          `/api/skill-dashboard/groups/${editingGroup.id}`,
          patchPayload
        );
        const updatedGroup = res?.data;

        setCatalogGroups((prev) =>
          prev.map((g) =>
            g.id === editingGroup.id
              ? {
                ...g,
                code: updatedGroup?.code ?? patchPayload.code,
                name: updatedGroup?.name ?? patchPayload.name,
                description: updatedGroup?.description ?? patchPayload.description,
                targetLevel: updatedGroup?.targetLevel ?? patchPayload.targetLevel,
                displayOrder: updatedGroup?.displayOrder ?? patchPayload.displayOrder,
                status: updatedGroup?.status ?? patchPayload.status,
              }
              : g
          )
        );
      } else {
        const postPayload = {
          frameworkId: 'fw-lumina-v1',
          code: trimmedCode,
          name: trimmedName,
          description: formDescription.trim() || null,
          targetLevel: formTargetLevel,
          displayOrder: Number(formDisplayOrder),
          status: formStatus,
        };

        const res = await api.post<CapabilityGroup>(
          '/api/skill-dashboard/groups',
          postPayload
        );
        const createdGroup = res?.data;

        const newGroupItem: CatalogGroupItem = {
          id: createdGroup?.id ?? `grp-${trimmedCode.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
          frameworkId: createdGroup?.frameworkId ?? 'fw-lumina-v1',
          code: createdGroup?.code ?? postPayload.code,
          name: createdGroup?.name ?? postPayload.name,
          description: createdGroup?.description ?? postPayload.description,
          targetLevel: createdGroup?.targetLevel ?? postPayload.targetLevel,
          displayOrder: createdGroup?.displayOrder ?? postPayload.displayOrder,
          status: createdGroup?.status ?? postPayload.status,
          skillsSummaryLabel: '0',
          skills: [],
        };

        setCatalogGroups((prev) => [...prev, newGroupItem]);
      }

      setIsGroupFormOpen(false);
      setEditingGroup(null);
    } catch (err: any) {
      const status = err?.response?.status;
      const errData = err?.response?.data?.error;
      if (status === 409 || errData?.code === 'CONFLICT') {
        setFormGeneralError(
          errData?.message || `Group code '${trimmedCode}' already exists in the framework.`
        );
      } else if (status === 400 || errData?.code === 'VALIDATION_ERROR') {
        if (errData?.details && Array.isArray(errData.details)) {
          const fieldErrors: Record<string, string> = {};
          for (const detail of errData.details) {
            if (detail.path) fieldErrors[detail.path] = detail.message;
          }
          setFormFieldErrors(fieldErrors);
        }
        setFormGeneralError(
          errData?.message || 'Validation error. Please check the fields below.'
        );
      } else if (status === 404) {
        setFormGeneralError(
          errData?.message || 'API endpoint not found (404). Failed to save capability group.'
        );
      } else {
        setFormGeneralError(
          errData?.message || err?.message || 'Failed to save capability group. Please try again.'
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSkillFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors: Record<string, string> = {};
    const trimmedCode = formSkillCode.trim().toUpperCase();
    const trimmedName = formSkillName.trim();

    if (!formSkillGroupId) {
      errors.groupId = 'Parent Capability Group is required';
    }

    if (!trimmedCode) {
      errors.code = 'Skill Code is required';
    } else if (trimmedCode.length > 50) {
      errors.code = 'Skill Code must not exceed 50 characters';
    } else {
      // Check duplicate skill code in the framework
      const isDuplicate = catalogGroups.some((g) =>
        g.skills.some(
          (s) =>
            s.code.toUpperCase() === trimmedCode &&
            (!editingSkill || s.id !== editingSkill.id)
        )
      );
      if (isDuplicate) {
        errors.code = `Skill Code '${trimmedCode}' already exists in this framework.`;
      }
    }

    if (!trimmedName) {
      errors.name = 'Technical Skill Name is required';
    } else if (trimmedName.length > 150) {
      errors.name = 'Technical Skill Name must not exceed 150 characters';
    }

    if (formSkillTargetLevel !== null) {
      if (
        !Number.isInteger(formSkillTargetLevel) ||
        formSkillTargetLevel < 0 ||
        formSkillTargetLevel > 5
      ) {
        errors.targetLevel =
          'Target Level must be an integer between 0 and 5, or None (per API contract SD-03).';
      }
    }

    const orderNum = Number(formSkillDisplayOrder);
    if (
      formSkillDisplayOrder === '' ||
      isNaN(orderNum) ||
      !Number.isInteger(orderNum) ||
      orderNum < 0
    ) {
      errors.displayOrder = 'Display Order must be a non-negative integer';
    }

    if (formSkillDescription && formSkillDescription.length > 500) {
      errors.description = 'Description must not exceed 500 characters';
    }

    setSkillFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setIsSkillSubmitting(true);
    setSkillGeneralError(null);

    try {
      if (editingSkill) {
        const patchPayload = {
          code: trimmedCode,
          name: trimmedName,
          description: formSkillDescription.trim() || null,
          targetLevel: formSkillTargetLevel,
          displayOrder: Number(formSkillDisplayOrder),
          status: formSkillStatus,
        };

        const res = await api.patch<Skill>(
          `/api/skill-dashboard/skills/${editingSkill.id}`,
          patchPayload
        );
        const updatedSkill = res?.data;

        setCatalogGroups((prev) =>
          prev.map((g) => {
            if (g.id !== formSkillGroupId) return g;
            const updatedSkills = g.skills.map((s) =>
              s.id === editingSkill.id
                ? {
                  ...s,
                  code: updatedSkill?.code ?? patchPayload.code,
                  name: updatedSkill?.name ?? patchPayload.name,
                  description: updatedSkill?.description ?? patchPayload.description,
                  targetLevel: updatedSkill?.targetLevel ?? patchPayload.targetLevel,
                  displayOrder: updatedSkill?.displayOrder ?? patchPayload.displayOrder,
                  status: updatedSkill?.status ?? patchPayload.status,
                }
                : s
            );
            const activeCount = updatedSkills.filter((s) => s.status === 'ACTIVE').length;
            const inactiveCount = updatedSkills.filter((s) => s.status === 'INACTIVE').length;
            const skillsSummaryLabel =
              inactiveCount > 0
                ? `${activeCount} active / ${inactiveCount} inactive`
                : `${activeCount}`;
            return { ...g, skills: updatedSkills, skillsSummaryLabel };
          })
        );
      } else {
        const postPayload = {
          groupId: formSkillGroupId,
          code: trimmedCode,
          name: trimmedName,
          description: formSkillDescription.trim() || null,
          targetLevel: formSkillTargetLevel,
          displayOrder: Number(formSkillDisplayOrder),
          status: formSkillStatus,
        };

        const res = await api.post<Skill>('/api/skill-dashboard/skills', postPayload);
        const createdSkill = res?.data;

        const newSkillItem: CatalogSkillItem = {
          id: createdSkill?.id ?? `sk-${trimmedCode.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
          groupId: formSkillGroupId,
          code: createdSkill?.code ?? postPayload.code,
          name: createdSkill?.name ?? postPayload.name,
          description: createdSkill?.description ?? postPayload.description,
          targetLevel: createdSkill?.targetLevel ?? postPayload.targetLevel,
          displayOrder: createdSkill?.displayOrder ?? postPayload.displayOrder,
          status: createdSkill?.status ?? postPayload.status,
          createdAt: createdSkill?.createdAt ?? new Date().toISOString(),
          updatedAt: createdSkill?.updatedAt ?? new Date().toISOString(),
        };

        setCatalogGroups((prev) =>
          prev.map((g) => {
            if (g.id !== formSkillGroupId) return g;
            const updatedSkills = [...g.skills, newSkillItem];
            const activeCount = updatedSkills.filter((s) => s.status === 'ACTIVE').length;
            const inactiveCount = updatedSkills.filter((s) => s.status === 'INACTIVE').length;
            const skillsSummaryLabel =
              inactiveCount > 0
                ? `${activeCount} active / ${inactiveCount} inactive`
                : `${activeCount}`;
            return { ...g, skills: updatedSkills, skillsSummaryLabel };
          })
        );
      }

      setIsSkillFormOpen(false);
      setEditingSkill(null);
    } catch (err: any) {
      const status = err?.response?.status;
      const errData = err?.response?.data?.error;
      if (status === 409 || errData?.code === 'CONFLICT') {
        setSkillGeneralError(
          errData?.message || `Skill code '${trimmedCode}' already exists in the framework.`
        );
      } else if (status === 400 || errData?.code === 'VALIDATION_ERROR') {
        if (errData?.details && Array.isArray(errData.details)) {
          const fieldErrors: Record<string, string> = {};
          for (const detail of errData.details) {
            if (detail.path) fieldErrors[detail.path] = detail.message;
          }
          setSkillFieldErrors(fieldErrors);
        }
        setSkillGeneralError(
          errData?.message || 'Validation error. Please check the fields below.'
        );
      } else if (status === 404) {
        setSkillGeneralError(
          errData?.message || 'API endpoint not found (404). Failed to save skill.'
        );
      } else {
        setSkillGeneralError(
          errData?.message || err?.message || 'Failed to save skill. Please try again.'
        );
      }
    } finally {
      setIsSkillSubmitting(false);
    }
  };

  const sortedGroups = useMemo(
    () => [...catalogGroups].sort((a, b) => a.displayOrder - b.displayOrder),
    [catalogGroups]
  );

  const selectedGroup = useMemo(
    () =>
      sortedGroups.find((g) => g.id === activeCatalogGroupId) ??
      sortedGroups.find((g) => g.id === 'grp-ai') ??
      sortedGroups[0] ??
      null,
    [sortedGroups, activeCatalogGroupId]
  );

  const sortedSkills = useMemo(
    () =>
      selectedGroup
        ? [...selectedGroup.skills].sort((a, b) => a.displayOrder - b.displayOrder)
        : [],
    [selectedGroup]
  );

  // Tab 2 Skills list: when skillGroupFilter is '' or 'ALL', shows all skills across all groups
  const tabSkillsList = useMemo(() => {
    if (!skillGroupFilter || skillGroupFilter === 'ALL') {
      const all: (CatalogSkillItem & { parentGroupId: string })[] = [];
      sortedGroups.forEach((group) => {
        const skillsInGroup = [...group.skills].sort((a, b) => a.displayOrder - b.displayOrder);
        skillsInGroup.forEach((skill) => {
          all.push({
            ...skill,
            parentGroupId: group.id,
          });
        });
      });
      return all;
    }
    const matchedGroup = sortedGroups.find((g) => g.id === skillGroupFilter);
    if (!matchedGroup) return [];
    return matchedGroup.skills
      .map((skill) => ({
        ...skill,
        parentGroupId: matchedGroup.id,
      }))
      .sort((a, b) => a.displayOrder - b.displayOrder);
  }, [sortedGroups, skillGroupFilter]);

  const requestToggleGroupStatus = (group: CatalogGroupItem) => {
    setPendingStatusChange({
      entityType: 'GROUP',
      groupId: group.id,
      name: group.name,
      code: group.code,
      currentStatus: group.status,
      nextStatus: group.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE',
    });
  };

  const requestToggleSkillStatus = (groupId: string, skill: CatalogSkillItem) => {
    setPendingStatusChange({
      entityType: 'SKILL',
      groupId,
      skillId: skill.id,
      name: skill.name,
      code: skill.code,
      currentStatus: skill.status,
      nextStatus: skill.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE',
    });
  };

  const handleConfirmStatusChange = async () => {
    if (!pendingStatusChange) return;

    if (pendingStatusChange.entityType === 'GROUP') {
      const targetGroupId = pendingStatusChange.groupId;
      const nextStatus = pendingStatusChange.nextStatus;
      try {
        await api.patch(`/api/skill-dashboard/groups/${targetGroupId}`, {
          status: nextStatus,
        });
        setCatalogGroups((prev) =>
          prev.map((grp) => (grp.id === targetGroupId ? { ...grp, status: nextStatus } : grp))
        );
      } catch {
        // Do NOT update catalogGroups when API fails
      } finally {
        setPendingStatusChange(null);
      }
    } else if (pendingStatusChange.entityType === 'SKILL' && pendingStatusChange.skillId) {
      const targetGroupId = pendingStatusChange.groupId;
      const targetSkillId = pendingStatusChange.skillId;
      const nextStatus = pendingStatusChange.nextStatus;
      try {
        await api.patch(`/api/skill-dashboard/skills/${targetSkillId}`, {
          status: nextStatus,
        });
        setCatalogGroups((prev) =>
          prev.map((grp) => {
            if (grp.id !== targetGroupId) return grp;
            const updatedSkills = grp.skills.map((sk) =>
              sk.id === targetSkillId ? { ...sk, status: nextStatus } : sk
            );
            const activeCount = updatedSkills.filter((s) => s.status === 'ACTIVE').length;
            const inactiveCount = updatedSkills.filter((s) => s.status === 'INACTIVE').length;
            const skillsSummaryLabel =
              inactiveCount > 0
                ? `${activeCount} active / ${inactiveCount} inactive`
                : `${activeCount}`;
            return { ...grp, skills: updatedSkills, skillsSummaryLabel };
          })
        );
      } catch {
        // Do NOT update catalogGroups when API fails
      } finally {
        setPendingStatusChange(null);
      }
    }
  };

  if (!isOpen) return null;

  return (
    <div
      data-testid="framework-management-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="framework-management-title"
    >
      {/* Backdrop */}
      <div
        data-testid="framework-management-backdrop"
        className="fixed inset-0 bg-black/45 transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal Panel matching template image */}
      <div className="relative z-10 w-full max-w-[1140px] bg-white rounded-2xl border border-gray-200 shadow-2xl p-6 space-y-5 my-auto">
        {/* Header Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2
              id="framework-management-title"
              data-testid="framework-management-title"
              className="text-lg font-bold text-gray-900"
            >
              Capability Framework &amp; Skill Catalog Management
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Only the Active Framework can be used for new assessments • Hard deletion is disabled
              for skills with historical records.
            </p>
          </div>

          {/* 3 Header Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              data-testid="close-framework-modal-button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-gray-300 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors cursor-pointer shadow-2xs"
            >
              <ArrowUp size={14} />
              <span>Close / Dashboard</span>
            </button>

            <button
              type="button"
              data-testid="add-capability-group-button"
              onClick={handleOpenAddGroup}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-gray-300 bg-white text-xs font-semibold text-gray-800 hover:bg-gray-50 transition-colors cursor-pointer shadow-2xs"
            >
              <Plus size={14} />
              <span>Add Capability Group</span>
            </button>

            <button
              type="button"
              data-testid="add-new-skill-button"
              onClick={() => {
                const targetGroupId =
                  (activeTab === 'skills' && skillGroupFilter && skillGroupFilter !== 'ALL')
                    ? skillGroupFilter
                    : selectedGroup?.id ||
                    activeCatalogGroupId ||
                    sortedGroups[0]?.id ||
                    catalogGroups[0]?.id ||
                    'grp-ai';
                handleOpenAddSkill(targetGroupId);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors cursor-pointer shadow-2xs"
            >
              <Plus size={14} />
              <span>Add New Skill</span>
            </button>
          </div>
        </div>

        {/* Tab Navigation Bar: Tab 1: Capability Groups | Tab 2: Skills | Tab 3: Change History */}
        <div className="flex items-center gap-2 border-b border-gray-200 text-xs font-semibold">
          <button
            type="button"
            data-testid="tab-capability-groups"
            onClick={() => setActiveTab('groups')}
            className={`px-4 py-2.5 border-b-2 transition-colors cursor-pointer flex items-center gap-2 ${activeTab === 'groups'
              ? 'border-indigo-600 text-indigo-600 font-bold'
              : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
          >
            <span>1. Capability Groups</span>
          </button>

          <button
            type="button"
            data-testid="tab-skills"
            onClick={() => setActiveTab('skills')}
            className={`px-4 py-2.5 border-b-2 transition-colors cursor-pointer flex items-center gap-2 ${activeTab === 'skills'
              ? 'border-indigo-600 text-indigo-600 font-bold'
              : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
          >
            <span>2. Skills</span>
          </button>

          <button
            type="button"
            data-testid="tab-change-history"
            onClick={() => setActiveTab('history')}
            className={`px-4 py-2.5 border-b-2 transition-colors cursor-pointer flex items-center gap-2 ${activeTab === 'history'
              ? 'border-indigo-600 text-indigo-600 font-bold'
              : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
          >
            <span>📜 Change History</span>
          </button>
        </div>

        {/* TAB 1 CONTENT: Groups and Selected Group Skills (Preserved exactly as SD-27 Tab 1) */}
        {activeTab === 'groups' && (
          <div data-testid="tab-groups-content" className="space-y-6">
            {/* Section 1: 1. Capability Groups in Framework */}
            <div className="space-y-2.5">
              <h3 className="text-xs font-bold text-gray-900">1. Capability Groups in Framework</h3>

              <div className="rounded-xl border border-gray-200 overflow-x-auto bg-white">
                <table
                  data-testid="framework-groups-table"
                  className="min-w-full divide-y divide-gray-100 text-left text-xs"
                >
                  <thead className="bg-gray-50/80 border-b border-gray-200">
                    <tr>
                      <th
                        scope="col"
                        className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider w-20"
                      >
                        ORDER
                      </th>
                      <th
                        scope="col"
                        className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider w-36"
                      >
                        GROUP CODE
                      </th>
                      <th
                        scope="col"
                        className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider"
                      >
                        CAPABILITY GROUP NAME
                      </th>
                      <th
                        scope="col"
                        className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider text-right w-36"
                      >
                        TARGET LEVEL
                      </th>
                      <th
                        scope="col"
                        className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider text-center w-44"
                      >
                        SKILLS
                      </th>
                      <th
                        scope="col"
                        className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider text-center w-28"
                      >
                        STATUS
                      </th>
                      <th
                        scope="col"
                        className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider text-right w-36"
                      >
                        ACTIONS
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 bg-white">
                    {sortedGroups.map((group) => {
                      const isSelected = selectedGroup?.id === group.id;
                      const isActive = group.status === 'ACTIVE';

                      return (
                        <tr
                          key={group.id}
                          data-testid={`catalog-group-row-${group.id}`}
                          onClick={() => setSelectedGroupId(group.id)}
                          className={`cursor-pointer transition-colors ${isSelected ? 'bg-indigo-50/60' : 'hover:bg-gray-50/70'
                            }`}
                        >
                          <td className="py-3 px-4 font-mono text-gray-600">#{group.displayOrder}</td>
                          <td className="py-3 px-4 font-mono text-gray-600">{group.code}</td>
                          <td className="py-3 px-4 font-bold text-gray-900">
                            {group.name}
                            {isSelected ? ' (Selected)' : ''}
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-bold text-gray-900">
                            {formatSkillLevel(group.targetLevel)}
                          </td>
                          <td className="py-3 px-4 text-center text-gray-600">
                            {group.skillsSummaryLabel ?? group.skills.length}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span
                              data-testid={`catalog-group-status-${group.id}`}
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${isActive
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-gray-100 text-gray-600 border-gray-300'
                                }`}
                            >
                              {isActive ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                          <td
                            className="py-3 px-4 text-right font-semibold text-indigo-600"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              data-testid={`edit-group-btn-${group.id}`}
                              onClick={() => handleOpenEditGroup(group)}
                              className="hover:text-indigo-800 hover:underline cursor-pointer"
                            >
                              Edit
                            </button>
                            <span className="mx-1 text-indigo-400">•</span>
                            <button
                              type="button"
                              data-testid={`toggle-group-status-btn-${group.id}`}
                              onClick={() => requestToggleGroupStatus(group)}
                              className="hover:text-indigo-800 hover:underline cursor-pointer"
                            >
                              {isActive ? 'Disable' : 'Enable'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Section 2: 2. Skills in "{selectedGroup.name}" */}
            <div className="space-y-2.5">
              <h3 data-testid="catalog-skills-section-title" className="text-xs font-bold text-gray-900">
                2. Skills in &ldquo;{selectedGroup?.name || 'Capability Group'}&rdquo;
              </h3>

              <div className="rounded-xl border border-gray-200 overflow-x-auto bg-white">
                <table
                  data-testid="framework-skills-table"
                  className="min-w-full divide-y divide-gray-100 text-left text-xs"
                >
                  <thead className="bg-gray-50/80 border-b border-gray-200">
                    <tr>
                      <th
                        scope="col"
                        className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider w-20"
                      >
                        ORDER
                      </th>
                      <th
                        scope="col"
                        className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider w-36"
                      >
                        SKILL CODE
                      </th>
                      <th
                        scope="col"
                        className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider w-56"
                      >
                        SKILL NAME
                      </th>
                      <th
                        scope="col"
                        className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider text-right w-28"
                      >
                        SKILL TARGET
                      </th>
                      <th
                        scope="col"
                        className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider text-center w-28"
                      >
                        STATUS
                      </th>
                      <th
                        scope="col"
                        className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider"
                      >
                        HISTORY PRESERVATION RULE
                      </th>
                      <th
                        scope="col"
                        className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider text-right w-32"
                      >
                        ACTIONS
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 bg-white">
                    {sortedSkills.map((skill) => {
                      const isActive = skill.status === 'ACTIVE';

                      return (
                        <tr key={skill.id} data-testid={`catalog-skill-row-${skill.id}`}>
                          <td className="py-3.5 px-4 font-mono text-gray-600">#{skill.displayOrder}</td>
                          <td className="py-3.5 px-4 font-mono text-gray-600">{skill.code}</td>
                          <td className="py-3.5 px-4 font-bold">
                            {skill.isHighlightedLink ? (
                              <span className="text-indigo-600 inline-flex items-center gap-1">
                                <span>{skill.name}</span>
                                <span aria-hidden="true">↗</span>
                              </span>
                            ) : (
                              <span className="text-gray-900">{skill.name}</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono text-gray-700">
                            {formatSkillLevel(skill.targetLevel)}
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            <span
                              data-testid={`catalog-skill-status-${skill.id}`}
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${isActive
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-gray-100 text-gray-600 border-gray-300'
                                }`}
                            >
                              {isActive ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            {isActive ? (
                              <span className="text-gray-500">Active for new assessments</span>
                            ) : (
                              <span className="text-amber-700 font-medium inline-flex items-start gap-1.5">
                                <AlertTriangle size={14} className="text-amber-600 shrink-0 mt-0.5" />
                                <span>
                                  {skill.historicalNote ||
                                    'History exists: Item will be hidden, not deleted.'}
                                </span>
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right font-semibold">
                            {isActive ? (
                              <div className="text-indigo-600">
                                <button
                                  type="button"
                                  data-testid={`edit-skill-btn-${skill.id}`}
                                  onClick={() =>
                                    selectedGroup && handleOpenEditSkill(skill, selectedGroup.id)
                                  }
                                  className="hover:text-indigo-800 hover:underline cursor-pointer"
                                >
                                  Edit
                                </button>
                                <span className="mx-1 text-indigo-400">•</span>
                                <button
                                  type="button"
                                  data-testid={`toggle-skill-status-btn-${skill.id}`}
                                  onClick={() =>
                                    selectedGroup && requestToggleSkillStatus(selectedGroup.id, skill)
                                  }
                                  className="hover:text-indigo-800 hover:underline cursor-pointer"
                                >
                                  Disable
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                data-testid={`toggle-skill-status-btn-${skill.id}`}
                                onClick={() =>
                                  selectedGroup && requestToggleSkillStatus(selectedGroup.id, skill)
                                }
                                className="text-emerald-600 hover:text-emerald-700 hover:underline cursor-pointer"
                              >
                                Re-enable
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2 CONTENT: Dedicated Skills Catalog Management with Group Filter */}
        {activeTab === 'skills' && (
          <div data-testid="tab-skills-content" className="space-y-4">
            {/* Filter bar */}
            <div className="flex items-center gap-2.5 p-3.5 bg-gray-50/70 border border-gray-200 rounded-xl">
              <label
                htmlFor="skill-tab-group-filter"
                className="text-xs font-bold text-gray-700 whitespace-nowrap"
              >
                Capability Group:
              </label>
              <select
                id="skill-tab-group-filter"
                data-testid="skill-tab-group-filter"
                value={skillGroupFilter}
                onChange={(e) => setSkillGroupFilter(e.target.value)}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-gray-300 bg-white text-gray-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 cursor-pointer shadow-2xs"
              >
                <option value="">--All--</option>
                {sortedGroups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} ({g.code})
                  </option>
                ))}
              </select>
            </div>

            {/* Skills Table */}
            <div className="rounded-xl border border-gray-200 overflow-x-auto bg-white">
              <table
                data-testid="skills-tab-table"
                className="min-w-full divide-y divide-gray-100 text-left text-xs"
              >
                <thead className="bg-gray-50/80 border-b border-gray-200">
                  <tr>
                    <th
                      scope="col"
                      className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider w-20"
                    >
                      ORDER
                    </th>
                    <th
                      scope="col"
                      className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider w-36"
                    >
                      SKILL CODE
                    </th>
                    <th
                      scope="col"
                      className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider w-56"
                    >
                      SKILL NAME
                    </th>
                    <th
                      scope="col"
                      className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider text-right w-28"
                    >
                      TARGET LEVEL
                    </th>
                    <th
                      scope="col"
                      className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider text-center w-28"
                    >
                      STATUS
                    </th>
                    <th
                      scope="col"
                      className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider"
                    >
                      HISTORY PRESERVATION RULE
                    </th>
                    <th
                      scope="col"
                      className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider text-right w-32"
                    >
                      ACTIONS
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 bg-white">
                  {tabSkillsList.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-gray-500 text-xs">
                        No skills in this capability group.
                      </td>
                    </tr>
                  ) : (
                    tabSkillsList.map((skill) => {
                      const isActive = skill.status === 'ACTIVE';
                      return (
                        <tr key={`${skill.parentGroupId}-${skill.id}`} data-testid={`skills-tab-row-${skill.id}`}>
                          <td className="py-3.5 px-4 font-mono text-gray-600">#{skill.displayOrder}</td>
                          <td className="py-3.5 px-4 font-mono text-gray-600">{skill.code}</td>
                          <td className="py-3.5 px-4 font-bold text-gray-900">{skill.name}</td>
                          <td className="py-3.5 px-4 text-right font-mono text-gray-700">
                            {formatSkillLevel(skill.targetLevel)}
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            <span
                              data-testid={`skills-tab-status-${skill.id}`}
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${isActive
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-gray-100 text-gray-600 border-gray-300'
                                }`}
                            >
                              {isActive ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            {isActive ? (
                              <span className="text-gray-500">Active for new assessments</span>
                            ) : (
                              <span className="text-amber-700 font-medium inline-flex items-start gap-1.5">
                                <AlertTriangle size={14} className="text-amber-600 shrink-0 mt-0.5" />
                                <span>
                                  {skill.historicalNote ||
                                    'History exists: Item will be hidden, not deleted.'}
                                </span>
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right font-semibold">
                            {isActive ? (
                              <div className="text-indigo-600">
                                <button
                                  type="button"
                                  data-testid={`skill-tab-edit-btn-${skill.id}`}
                                  onClick={() => handleOpenEditSkill(skill, skill.parentGroupId)}
                                  className="hover:text-indigo-800 hover:underline cursor-pointer"
                                >
                                  Edit
                                </button>
                                <span className="mx-1 text-indigo-400">•</span>
                                <button
                                  type="button"
                                  data-testid={`skill-tab-toggle-status-btn-${skill.id}`}
                                  onClick={() =>
                                    requestToggleSkillStatus(skill.parentGroupId, skill)
                                  }
                                  className="hover:text-indigo-800 hover:underline cursor-pointer"
                                >
                                  Disable
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                data-testid={`skill-tab-toggle-status-btn-${skill.id}`}
                                onClick={() =>
                                  requestToggleSkillStatus(skill.parentGroupId, skill)
                                }
                                className="text-emerald-600 hover:text-emerald-700 hover:underline cursor-pointer"
                              >
                                Re-enable
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3 CONTENT: Change History (Audit Trail) */}
        {activeTab === 'history' && (
          <div data-testid="tab-history-content" className="space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-gray-100">
              <div>
                <h3 className="text-sm font-bold text-gray-900 flex items-center gap-1.5">
                  <span>📜</span>
                  <span>Change History</span>
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Chronological record of framework configuration, group targets, and skill status
                  updates.
                </p>
              </div>
            </div>

            {/* Loading State */}
            {isAuditLoading && (
              <div
                data-testid="audit-history-loading"
                className="p-8 text-center text-xs text-gray-500 flex flex-col items-center justify-center gap-2"
              >
                <div className="w-5 h-5 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
                <span>Loading change history records...</span>
              </div>
            )}

            {/* Error State */}
            {!isAuditLoading && auditError && (
              <div
                data-testid="audit-history-error"
                className="p-4 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl flex items-start gap-2.5"
              >
                <AlertTriangle size={16} className="shrink-0 mt-0.5 text-red-600" />
                <div>
                  <p className="font-semibold">Unable to load change history</p>
                  <p className="mt-0.5 text-red-600">
                    {auditError}. Note: Backend Audit History API (SD-12) may not yet be available
                    or returned an error.
                  </p>
                </div>
              </div>
            )}

            {/* Empty State */}
            {!isAuditLoading && !auditError && auditLogs.length === 0 && (
              <div
                data-testid="audit-history-empty"
                className="p-8 text-center bg-gray-50/70 border border-gray-200 rounded-xl text-xs text-gray-500 space-y-1"
              >
                <p className="font-semibold text-gray-700">No change history records found</p>
                <p>No audit trail entries exist for this capability framework yet.</p>
              </div>
            )}

            {/* List State */}
            {!isAuditLoading && !auditError && auditLogs.length > 0 && (
              <div data-testid="audit-history-list" className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
                {auditLogs.map((log) => (
                  <div
                    key={log.id}
                    data-testid={`audit-log-item-${log.id}`}
                    className={`p-3.5 bg-white rounded-xl border border-gray-200 border-l-4 ${getAuditBorderColor(
                      log.action
                    )} shadow-2xs space-y-1`}
                  >
                    <h4
                      data-testid={`audit-log-title-${log.id}`}
                      className="text-xs font-bold text-gray-900"
                    >
                      {getAuditTitle(log)}
                    </h4>
                    <p
                      data-testid={`audit-log-summary-${log.id}`}
                      className="text-xs text-gray-700 leading-relaxed"
                    >
                      {getAuditSummary(log)}
                    </p>
                    <p data-testid={`audit-log-meta-${log.id}`} className="text-[11px] text-gray-400">
                      {formatAuditTimestamp(log.changedAt)} • by {log.changedBy || 'Demo Admin'}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Confirmation Dialog Card for Disable / Enable Group or Skill */}
        {pendingStatusChange && (
          <div
            data-testid="status-change-confirm-card"
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="status-change-confirm-title"
          >
            <div
              className="fixed inset-0 bg-black/40"
              onClick={() => setPendingStatusChange(null)}
              aria-hidden="true"
            />
            <div className="relative z-10 w-full max-w-md bg-white rounded-xl border border-gray-200 shadow-2xl p-5 space-y-4">
              <div className="flex items-start gap-3">
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${pendingStatusChange.nextStatus === 'INACTIVE'
                    ? 'bg-amber-100 text-amber-600'
                    : 'bg-emerald-100 text-emerald-600'
                    }`}
                >
                  <AlertTriangle size={20} />
                </div>
                <div className="space-y-1">
                  <h4
                    id="status-change-confirm-title"
                    data-testid="status-change-confirm-title"
                    className="text-sm font-bold text-gray-900"
                  >
                    {pendingStatusChange.nextStatus === 'INACTIVE' ? 'Confirm Disable' : 'Confirm Enable'}{' '}
                    {pendingStatusChange.entityType === 'GROUP' ? 'Capability Group' : 'Skill'}
                  </h4>
                  <p className="text-xs text-gray-600 leading-relaxed">
                    Are you sure you want to{' '}
                    <strong>
                      {pendingStatusChange.nextStatus === 'INACTIVE' ? 'disable' : 'enable'}
                    </strong>{' '}
                    <span className="font-semibold text-gray-900">
                      &ldquo;{pendingStatusChange.name}&rdquo;
                    </span>{' '}
                    (<span className="font-mono">{pendingStatusChange.code}</span>)?{' '}
                    {pendingStatusChange.nextStatus === 'INACTIVE'
                      ? 'It will be hidden from new assessment forms while preserving all historical assessment records.'
                      : 'It will become active and available for new assessments.'}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-gray-100">
                <button
                  type="button"
                  data-testid="cancel-status-change-btn"
                  onClick={() => setPendingStatusChange(null)}
                  className="px-3.5 py-1.5 rounded-lg border border-gray-300 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  data-testid="confirm-status-change-btn"
                  onClick={handleConfirmStatusChange}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white transition-colors cursor-pointer ${pendingStatusChange.nextStatus === 'INACTIVE'
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                    }`}
                >
                  {pendingStatusChange.nextStatus === 'INACTIVE' ? 'Confirm Disable' : 'Confirm Enable'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Capability Group Create / Edit Form Modal */}
        {isGroupFormOpen && (
          <div
            data-testid="group-form-modal"
            className="fixed inset-0 z-60 flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-labelledby="group-form-title"
          >
            <div
              data-testid="group-form-backdrop"
              className="fixed inset-0 bg-black/45 transition-opacity"
              onClick={handleCloseGroupForm}
              aria-hidden="true"
            />
            <div className="relative z-10 w-full max-w-[700px] bg-white rounded-2xl border border-gray-200 shadow-2xl overflow-hidden my-auto">
              {/* Header */}
              <div className="px-6 py-4.5 border-b border-gray-100 flex items-start justify-between">
                <div>
                  <h3
                    id="group-form-title"
                    data-testid="group-form-title"
                    className="text-lg font-bold text-gray-900"
                  >
                    Add / Edit Capability Group
                  </h3>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Configure capability group, expected target level, display order, and active status.
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="close-group-form-btn"
                  onClick={handleCloseGroupForm}
                  className="text-gray-400 hover:text-gray-600 transition-colors p-1 rounded-lg hover:bg-gray-100 cursor-pointer"
                  aria-label="Close form"
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleGroupFormSubmit} noValidate>
                <div className="px-6 py-5 space-y-4 max-h-[75vh] overflow-y-auto">
                  {formGeneralError && (
                    <div
                      data-testid="group-form-error"
                      className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl flex items-start gap-2"
                    >
                      <AlertTriangle size={16} className="shrink-0 mt-0.5 text-red-600" />
                      <span>{formGeneralError}</span>
                    </div>
                  )}

                  {/* 1. Applicable Capability Framework * */}
                  <div>
                    <label className="block text-xs font-bold text-gray-900 mb-1.5">
                      1. Applicable Capability Framework <span className="text-red-500">*</span>
                    </label>
                    <div
                      data-testid="group-framework-display"
                      className="w-full px-3.5 py-2.5 bg-gray-50/80 border border-gray-200 rounded-xl text-xs sm:text-sm text-gray-600 font-medium flex items-center justify-between select-none cursor-not-allowed shadow-2xs"
                    >
                      <span>Lumina Tech Competency Framework</span>
                      <span className="border border-emerald-300 bg-emerald-50 text-emerald-700 text-[11px] font-bold px-2.5 py-0.5 rounded-full tracking-wider">
                        ACTIVE
                      </span>
                    </div>
                  </div>

                  {/* 2 & 3. Code and Display Order */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                    <div className="sm:col-span-2">
                      <label htmlFor="group-code-input" className="block text-xs font-bold text-gray-900 mb-1.5">
                        2. Capability Group Code <span className="text-red-500">*</span>
                      </label>
                      <input
                        id="group-code-input"
                        data-testid="group-code-input"
                        type="text"
                        maxLength={50}
                        value={formCode}
                        onChange={(e) => setFormCode(e.target.value.toUpperCase())}
                        className={`w-full px-3.5 py-2 text-xs sm:text-sm font-mono rounded-xl border ${formFieldErrors.code ? 'border-red-500 bg-red-50/20' : 'border-gray-200'
                          } focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 transition-colors`}
                      />
                      {formFieldErrors.code && (
                        <p data-testid="group-code-error" className="text-[11px] text-red-600 mt-1 font-medium">
                          {formFieldErrors.code}
                        </p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="group-display-order-input" className="block text-xs font-bold text-gray-900 mb-1.5">
                        3. Display Order <span className="text-red-500">*</span>
                      </label>
                      <input
                        id="group-display-order-input"
                        data-testid="group-display-order-input"
                        type="number"
                        min="0"
                        step="1"
                        placeholder="6"
                        value={formDisplayOrder}
                        onChange={(e) => setFormDisplayOrder(e.target.value)}
                        className={`w-full px-3.5 py-2 text-xs sm:text-sm rounded-xl border ${formFieldErrors.displayOrder ? 'border-red-500 bg-red-50/20' : 'border-gray-200'
                          } focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 transition-colors`}
                      />
                      {formFieldErrors.displayOrder && (
                        <p data-testid="group-display-order-error" className="text-[11px] text-red-600 mt-1 font-medium">
                          {formFieldErrors.displayOrder}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* 4. Capability Group Name * */}
                  <div>
                    <label htmlFor="group-name-input" className="block text-xs font-bold text-gray-900 mb-1.5">
                      4. Capability Group Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="group-name-input"
                      data-testid="group-name-input"
                      type="text"
                      maxLength={150}
                      value={formName}
                      onChange={(e) => setFormName(e.target.value)}
                      className={`w-full px-3.5 py-2 text-xs sm:text-sm rounded-xl border ${formFieldErrors.name ? 'border-red-500 bg-red-50/20' : 'border-gray-200'
                        } focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 transition-colors`}
                    />
                    {formFieldErrors.name && (
                      <p data-testid="group-name-error" className="text-[11px] text-red-600 mt-1 font-medium">
                        {formFieldErrors.name}
                      </p>
                    )}
                  </div>

                  {/* 5. Capability Group Description */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="group-description-input" className="block text-xs font-bold text-gray-900">
                        5. Capability Group Description
                      </label>
                      <span
                        data-testid="group-description-counter"
                        className={`text-[11px] font-medium ${formDescription.length >= 500 ? 'text-red-500 font-semibold' : 'text-gray-400'
                          }`}
                      >
                        {formDescription.length} / 500 chars
                      </span>
                    </div>
                    <textarea
                      id="group-description-input"
                      data-testid="group-description-input"
                      rows={3}
                      maxLength={500}
                      value={formDescription}
                      onChange={(e) => {
                        setFormDescription(e.target.value.slice(0, 500));
                      }}
                      className={`w-full px-3.5 py-2 text-xs sm:text-sm rounded-xl border ${formFieldErrors.description ? 'border-red-500 bg-red-50/20' : 'border-gray-200'
                        } focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 transition-colors`}
                    />
                    {formFieldErrors.description && (
                      <p data-testid="group-description-error" className="text-[11px] text-red-600 mt-1 font-medium">
                        {formFieldErrors.description}
                      </p>
                    )}
                  </div>

                  {/* 6. Expected Group Target Level (Scale 0 - 5) */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="block text-xs font-bold text-gray-900">
                        6. Expected Group Target Level (Scale 0 – 5)
                      </label>
                      <span
                        data-testid="group-target-level-selected-badge"
                        className="text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-200/80 px-2.5 py-0.5 rounded-lg"
                      >
                        Selected: {getTargetLevelDisplay(formTargetLevel)}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 sm:grid-cols-7 gap-2">
                      {TARGET_LEVEL_OPTIONS.map((opt) => {
                        const isSelected = formTargetLevel === opt.value;
                        return (
                          <button
                            key={opt.label}
                            type="button"
                            data-testid={`target-level-btn-${opt.testId}`}
                            onClick={() => {
                              setFormTargetLevel(opt.value);
                              if (formFieldErrors.targetLevel) {
                                setFormFieldErrors((prev) => {
                                  const copy = { ...prev };
                                  delete copy.targetLevel;
                                  return copy;
                                });
                              }
                            }}
                            className={`py-2 px-1 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1 ${isSelected
                              ? `border-2 border-indigo-600 ring-2 ring-indigo-200/60 shadow-xs ${opt.selectedBg} ${opt.selectedText}`
                              : `border ${opt.border} ${opt.bg} ${opt.text} hover:opacity-90`
                              }`}
                          >
                            <span>{opt.label}</span>
                            {isSelected && <span className="text-[11px]">✓</span>}
                          </button>
                        );
                      })}
                    </div>
                    {formFieldErrors.targetLevel && (
                      <p data-testid="group-target-level-error" className="text-[11px] text-red-600 mt-1 font-medium">
                        {formFieldErrors.targetLevel}
                      </p>
                    )}
                  </div>

                  {/* 7. Status */}
                  <div>
                    <label className="block text-xs font-bold text-gray-900 mb-1.5">
                      7. Status
                    </label>
                    <div
                      data-testid="group-status-card"
                      onClick={() => setFormStatus((prev) => (prev === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'))}
                      className={`p-3.5 sm:p-4 rounded-xl border flex items-center justify-between cursor-pointer transition-colors ${formStatus === 'ACTIVE'
                        ? 'bg-emerald-50/50 border-emerald-200'
                        : 'bg-gray-50 border-gray-200'
                        }`}
                    >
                      <div className="space-y-0.5 pr-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-2.5 h-2.5 rounded-full shrink-0 ${formStatus === 'ACTIVE' ? 'bg-emerald-600' : 'bg-gray-400'
                              }`}
                          />
                          <span
                            className={`text-xs sm:text-sm font-bold ${formStatus === 'ACTIVE' ? 'text-emerald-900' : 'text-gray-700'
                              }`}
                          >
                            {formStatus === 'ACTIVE' ? 'Active' : 'Inactive'}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={formStatus === 'ACTIVE'}
                        data-testid="group-status-toggle"
                        onClick={(e) => {
                          e.stopPropagation();
                          setFormStatus((prev) => (prev === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'));
                        }}
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-indigo-500/20 ${formStatus === 'ACTIVE' ? 'bg-emerald-500' : 'bg-gray-300'
                          }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${formStatus === 'ACTIVE' ? 'translate-x-5' : 'translate-x-0'
                            }`}
                        />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Footer */}
                <div className="px-6 py-4 border-t border-gray-100 bg-gray-50/50 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    data-testid="group-form-cancel-btn"
                    onClick={handleCloseGroupForm}
                    className="px-5 py-2 rounded-xl border border-gray-300 bg-white text-xs sm:text-sm font-semibold text-gray-700 hover:bg-gray-50 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    data-testid="group-form-submit-btn"
                    disabled={isSubmitting}
                    className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer flex items-center gap-1.5 shadow-sm"
                  >
                    {isSubmitting ? (
                      <span>Saving...</span>
                    ) : (
                      <>
                        <Check size={16} strokeWidth={2.5} />
                        <span>Save Capability Group</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Skill Create / Edit Form Modal */}
        {isSkillFormOpen && (
          <div
            data-testid="skill-form-modal"
            className="fixed inset-0 z-60 flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-labelledby="skill-form-title"
          >
            <div
              data-testid="skill-form-backdrop"
              className="fixed inset-0 bg-black/45 transition-opacity"
              onClick={handleCloseSkillForm}
              aria-hidden="true"
            />
            <div className="relative z-10 w-full max-w-[700px] bg-white rounded-2xl border border-gray-200 shadow-2xl overflow-hidden my-auto">
              {/* Header */}
              <div className="px-6 py-4.5 border-b border-gray-100 flex items-start justify-between">
                <div>
                  <h3
                    id="skill-form-title"
                    data-testid="skill-form-title"
                    className="text-lg font-bold text-gray-900"
                  >
                    {editingSkill ? 'Edit Skill' : 'Add / Edit New Skill'}
                  </h3>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Assign Skill to a Capability Group and ensure Skill Code uniqueness across the entire Framework.
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="close-skill-form-btn"
                  onClick={handleCloseSkillForm}
                  className="text-gray-400 hover:text-gray-600 transition-colors p-1 rounded-lg hover:bg-gray-100 cursor-pointer"
                  aria-label="Close form"
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleSkillFormSubmit} noValidate>
                <div className="px-6 py-5 space-y-4 max-h-[75vh] overflow-y-auto">
                  {skillGeneralError && (
                    <div
                      data-testid="skill-form-error"
                      className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl flex items-start gap-2"
                    >
                      <AlertTriangle size={16} className="shrink-0 mt-0.5 text-red-600" />
                      <span>{skillGeneralError}</span>
                    </div>
                  )}

                  {/* Historical notice when editing */}
                  {editingSkill && (
                    <div
                      data-testid="skill-history-note"
                      className="p-3 bg-amber-50 border border-amber-200 text-amber-800 text-xs rounded-xl flex items-start gap-2"
                    >
                      <AlertTriangle size={16} className="shrink-0 mt-0.5 text-amber-600" />
                      <span>Skills with historical assessments should be set to INACTIVE instead of deleted.</span>
                    </div>
                  )}

                  {/* 1. Parent Capability Group * */}
                  <div>
                    <label htmlFor="skill-group-select" className="block text-xs font-bold text-gray-900 mb-1.5">
                      1. Parent Capability Group <span className="text-red-500">*</span>
                    </label>
                    <select
                      id="skill-group-select"
                      data-testid="skill-group-select"
                      disabled={!!editingSkill}
                      value={formSkillGroupId}
                      onChange={(e) => setFormSkillGroupId(e.target.value)}
                      className={`w-full px-3.5 py-2 text-xs sm:text-sm rounded-xl border ${skillFieldErrors.groupId ? 'border-red-500 bg-red-50/20' : 'border-gray-200'
                        } ${editingSkill
                          ? 'bg-gray-100 text-gray-600 cursor-not-allowed'
                          : 'bg-white text-gray-900 cursor-pointer'
                        } focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 transition-colors`}
                    >
                      <option value="" disabled>
                        Select Capability Group
                      </option>
                      {sortedGroups.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name} ({g.code})
                        </option>
                      ))}
                    </select>
                    {editingSkill && (
                      <p className="text-[11px] text-gray-500 mt-1">
                        Parent group cannot be changed in edit mode per API contract SD-03.
                      </p>
                    )}
                    {skillFieldErrors.groupId && (
                      <p data-testid="skill-group-error" className="text-[11px] text-red-600 mt-1 font-medium">
                        {skillFieldErrors.groupId}
                      </p>
                    )}
                  </div>

                  {/* 2 & 3. Skill Code & Column Order */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                    <div className="sm:col-span-2">
                      <label htmlFor="skill-code-input" className="block text-xs font-bold text-gray-900 mb-1.5">
                        2. Skill Code <span className="text-red-500">*</span>
                      </label>
                      <input
                        id="skill-code-input"
                        data-testid="skill-code-input"
                        type="text"
                        maxLength={50}
                        value={formSkillCode}
                        onChange={(e) => setFormSkillCode(e.target.value.toUpperCase())}
                        className={`w-full px-3.5 py-2 text-xs sm:text-sm font-mono rounded-xl border ${skillFieldErrors.code ? 'border-red-500 bg-red-50/20' : 'border-gray-200'
                          } focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 transition-colors`}
                      />
                      {skillFieldErrors.code && (
                        <p data-testid="skill-code-error" className="text-[11px] text-red-600 mt-1 font-medium">
                          {skillFieldErrors.code}
                        </p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="skill-display-order-input" className="block text-xs font-bold text-gray-900 mb-1.5">
                        3. Column Order <span className="text-red-500">*</span>
                      </label>
                      <input
                        id="skill-display-order-input"
                        data-testid="skill-display-order-input"
                        type="number"
                        min="0"
                        step="1"
                        placeholder="5"
                        value={formSkillDisplayOrder}
                        onChange={(e) => setFormSkillDisplayOrder(e.target.value)}
                        className={`w-full px-3.5 py-2 text-xs sm:text-sm rounded-xl border ${skillFieldErrors.displayOrder ? 'border-red-500 bg-red-50/20' : 'border-gray-200'
                          } focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 transition-colors`}
                      />
                      {skillFieldErrors.displayOrder && (
                        <p data-testid="skill-display-order-error" className="text-[11px] text-red-600 mt-1 font-medium">
                          {skillFieldErrors.displayOrder}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* 4. Technical Skill Name * */}
                  <div>
                    <label htmlFor="skill-name-input" className="block text-xs font-bold text-gray-900 mb-1.5">
                      4. Technical Skill Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="skill-name-input"
                      data-testid="skill-name-input"
                      type="text"
                      maxLength={150}
                      value={formSkillName}
                      onChange={(e) => setFormSkillName(e.target.value)}
                      className={`w-full px-3.5 py-2 text-xs sm:text-sm rounded-xl border ${skillFieldErrors.name ? 'border-red-500 bg-red-50/20' : 'border-gray-200'
                        } focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 transition-colors`}
                    />
                    {skillFieldErrors.name && (
                      <p data-testid="skill-name-error" className="text-[11px] text-red-600 mt-1 font-medium">
                        {skillFieldErrors.name}
                      </p>
                    )}
                  </div>

                  {/* 5. Detailed Description & Evaluation Criteria */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="skill-description-input" className="block text-xs font-bold text-gray-900">
                        5. Detailed Description &amp; Evaluation Criteria
                      </label>
                      <span
                        data-testid="skill-description-counter"
                        className={`text-[11px] font-medium ${formSkillDescription.length >= 500 ? 'text-red-500 font-semibold' : 'text-gray-400'
                          }`}
                      >
                        {formSkillDescription.length} / 500 chars
                      </span>
                    </div>
                    <textarea
                      id="skill-description-input"
                      data-testid="skill-description-input"
                      rows={3}
                      maxLength={500}
                      value={formSkillDescription}
                      onChange={(e) => setFormSkillDescription(e.target.value.slice(0, 500))}
                      className={`w-full px-3.5 py-2 text-xs sm:text-sm rounded-xl border ${skillFieldErrors.description ? 'border-red-500 bg-red-50/20' : 'border-gray-200'
                        } focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 transition-colors`}
                    />
                    {skillFieldErrors.description && (
                      <p data-testid="skill-description-error" className="text-[11px] text-red-600 mt-1 font-medium">
                        {skillFieldErrors.description}
                      </p>
                    )}
                  </div>

                  {/* 6. Skill-Specific Target Level (Optional, 0 - 5) */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="block text-xs font-bold text-gray-900">
                        6. Skill-Specific Target Level (Optional, 0 – 5)
                      </label>
                      <span
                        data-testid="skill-target-level-selected-badge"
                        className="text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-200/80 px-2.5 py-0.5 rounded-lg"
                      >
                        Custom Target: {getSkillTargetLevelDisplay(formSkillTargetLevel)}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 sm:grid-cols-7 gap-2">
                      {SKILL_TARGET_LEVEL_OPTIONS.map((opt) => {
                        const isSelected = formSkillTargetLevel === opt.value;
                        return (
                          <button
                            key={opt.label}
                            type="button"
                            data-testid={`skill-target-level-btn-${opt.testId}`}
                            onClick={() => {
                              setFormSkillTargetLevel(opt.value);
                              if (skillFieldErrors.targetLevel) {
                                setSkillFieldErrors((prev) => {
                                  const copy = { ...prev };
                                  delete copy.targetLevel;
                                  return copy;
                                });
                              }
                            }}
                            className={`py-2 px-1 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1 ${isSelected
                              ? `border-2 border-indigo-600 ring-2 ring-indigo-200/60 shadow-xs ${opt.selectedBg} ${opt.selectedText}`
                              : `border ${opt.border} ${opt.bg} ${opt.text} hover:opacity-90`
                              }`}
                          >
                            <span>{opt.label}</span>
                            {isSelected && <span className="text-[11px]">✓</span>}
                          </button>
                        );
                      })}
                    </div>
                    {skillFieldErrors.targetLevel && (
                      <p data-testid="skill-target-level-error" className="text-[11px] text-red-600 mt-1 font-medium">
                        {skillFieldErrors.targetLevel}
                      </p>
                    )}
                  </div>

                  {/* 7. Skill Status & History Preservation Rule */}
                  <div>
                    <label className="block text-xs font-bold text-gray-900 mb-1.5">
                      7. Skill Status &amp; History Preservation Rule
                    </label>
                    <div
                      data-testid="skill-status-card"
                      onClick={() =>
                        setFormSkillStatus((prev) => (prev === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'))
                      }
                      className={`p-3.5 sm:p-4 rounded-xl border flex items-center justify-between cursor-pointer transition-colors ${formSkillStatus === 'ACTIVE'
                        ? 'bg-emerald-50/50 border-emerald-200'
                        : 'bg-gray-50 border-gray-200'
                        }`}
                    >
                      <div className="space-y-0.5 pr-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-2.5 h-2.5 rounded-full shrink-0 ${formSkillStatus === 'ACTIVE' ? 'bg-emerald-600' : 'bg-gray-400'
                              }`}
                          />
                          <span
                            className={`text-xs sm:text-sm font-bold ${formSkillStatus === 'ACTIVE' ? 'text-emerald-900' : 'text-gray-700'
                              }`}
                          >
                            {formSkillStatus === 'ACTIVE' ? 'Active' : 'Inactive'}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={formSkillStatus === 'ACTIVE'}
                        data-testid="skill-status-toggle"
                        onClick={(e) => {
                          e.stopPropagation();
                          setFormSkillStatus((prev) => (prev === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'));
                        }}
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-indigo-500/20 ${formSkillStatus === 'ACTIVE' ? 'bg-emerald-500' : 'bg-gray-300'
                          }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${formSkillStatus === 'ACTIVE' ? 'translate-x-5' : 'translate-x-0'
                            }`}
                        />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Footer */}
                <div className="px-6 py-4 border-t border-gray-100 bg-gray-50/50 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    data-testid="skill-form-cancel-btn"
                    onClick={handleCloseSkillForm}
                    className="px-5 py-2 rounded-xl border border-gray-300 bg-white text-xs sm:text-sm font-semibold text-gray-700 hover:bg-gray-50 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    data-testid="skill-form-submit-btn"
                    disabled={isSkillSubmitting}
                    className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer flex items-center gap-1.5 shadow-sm"
                  >
                    {isSkillSubmitting ? (
                      <span>Saving...</span>
                    ) : (
                      <>
                        <Check size={16} strokeWidth={2.5} />
                        <span>{editingSkill ? 'Save Changes' : 'Save New Skill'}</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
