import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, Plus, AlertTriangle, Check, Edit3, ChevronUp, ChevronDown } from 'lucide-react';
import api from '../lib/api';
import SideDrawer from '../components/common/SideDrawer';
import type {
  CapabilityFramework,
  CapabilityGroup,
  Skill,
  SkillAuditLogEntry,
  SkillDashboardStatus,
  SkillQuarter,
} from '../types/skillDashboard';
import { formatSkillLevel } from '../utils/skillDashboardFormat';
import { compareSortValues, nextSortConfig, type TableSortConfig } from '../utils/tableSort';

export interface CatalogSkillItem extends Skill {
  frameworkId?: string;
  historicalNote?: string;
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
    bg: 'bg-gray-50/80',
    text: 'text-gray-500',
    selectedBg: 'bg-gray-50/80',
    selectedText: 'text-indigo-700',
  },
  {
    value: 0,
    label: '0.0',
    testId: '0.0',
    border: 'border-gray-200',
    bg: 'bg-gray-50/80',
    text: 'text-gray-600',
    selectedBg: 'bg-gray-50/80',
    selectedText: 'text-gray-800',
  },
  {
    value: 1,
    label: '1.0',
    testId: '1.0',
    border: 'border-gray-200',
    bg: 'bg-gray-50/80',
    text: 'text-orange-700',
    selectedBg: 'bg-gray-50/80',
    selectedText: 'text-orange-800',
  },
  {
    value: 2,
    label: '2.0',
    testId: '2.0',
    border: 'border-gray-200',
    bg: 'bg-gray-50/80',
    text: 'text-amber-700',
    selectedBg: 'bg-gray-50/80',
    selectedText: 'text-amber-800',
  },
  {
    value: 3,
    label: '3.0',
    testId: '3.0',
    border: 'border-gray-200',
    bg: 'bg-gray-50/80',
    text: 'text-blue-700',
    selectedBg: 'bg-gray-50/80',
    selectedText: 'text-blue-800',
  },
  {
    value: 4,
    label: '4.0',
    testId: '4.0',
    border: 'border-gray-200',
    bg: 'bg-gray-50/80',
    text: 'text-emerald-700',
    selectedBg: 'bg-gray-50/80',
    selectedText: 'text-emerald-800',
  },
  {
    value: 5,
    label: '5.0',
    testId: '5.0',
    border: 'border-gray-200',
    bg: 'bg-gray-50/80',
    text: 'text-purple-700',
    selectedBg: 'bg-gray-50/80',
    selectedText: 'text-purple-800',
  },
];

const SKILL_TARGET_LEVEL_OPTIONS: TargetLevelOption[] = [
  {
    value: null,
    label: 'None',
    testId: 'none',
    border: 'border-gray-200',
    bg: 'bg-gray-50/80',
    text: 'text-gray-500',
    selectedBg: 'bg-gray-50/80',
    selectedText: 'text-indigo-700',
  },
  ...TARGET_LEVEL_OPTIONS.slice(1),
];

const formatAuditTimestamp = (isoString: string): string => {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const yyyy = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${mm}/${dd}/${yyyy} ${hh}:${min}`;
};

const getAuditAccentStyle = (entry: SkillAuditLogEntry): string => {
  if (entry.action === 'DEACTIVATE' || entry.action === 'DELETE') {
    return 'border-l-amber-500';
  }
  if (entry.action === 'LOCK' || entry.action === 'UNLOCK' || entry.action === 'ACTIVATE') {
    return 'border-l-emerald-500';
  }
  return 'border-l-indigo-600';
};

const getAuditSummary = (log: SkillAuditLogEntry) => {
  const entityLabel =
    log.entityType === 'FRAMEWORK'
      ? 'Framework'
      : log.entityType === 'GROUP'
        ? 'Capability Group'
        : log.entityType === 'SKILL'
          ? 'Skill'
          : log.entityType === 'PERIOD_LOCK'
            ? 'Assessment Period'
            : 'Assessment';

  const entityCode =
    (log.afterData?.code as string) || (log.beforeData?.code as string) || log.entityId;

  if (log.action === 'CREATE') {
    return {
      title: `Created ${entityLabel}  -  ${entityCode}`,
      detail: `Created new ${entityLabel.toLowerCase()} "${(log.afterData?.name as string) || entityCode}"`,
    };
  }

  if (log.action === 'ACTIVATE' || log.action === 'DEACTIVATE') {
    const prev = (log.beforeData?.status as string) || (log.action === 'DEACTIVATE' ? 'ACTIVE' : 'INACTIVE');
    const next = (log.afterData?.status as string) || (log.action === 'DEACTIVATE' ? 'INACTIVE' : 'ACTIVE');
    return {
      title: `Changed ${entityLabel} Status  -  ${entityCode}`,
      detail: `Status: ${prev}  ->  ${next}`,
    };
  }

  if (log.action === 'LOCK') {
    return {
      title: `Locked Assessment Period  -  ${log.year ?? ''}-${log.quarter ?? ''}`,
      detail: 'Period status: UNLOCKED  ->  LOCKED',
    };
  }

  if (log.action === 'UNLOCK') {
    return {
      title: `Unlocked Assessment Period  -  ${log.year ?? ''}-${log.quarter ?? ''}`,
      detail: 'Period status: LOCKED  ->  UNLOCKED',
    };
  }

  if (log.beforeData && log.afterData) {
    const changes: string[] = [];
    if (
      log.beforeData.targetLevel !== log.afterData.targetLevel &&
      log.afterData.targetLevel !== undefined
    ) {
      changes.push(
        `Changed Target from ${log.beforeData.targetLevel ?? 'None'}  ->  ${log.afterData.targetLevel ?? 'None'}`,
      );
    }
    if (log.beforeData.status !== log.afterData.status && log.afterData.status !== undefined) {
      changes.push(`Status: ${String(log.beforeData.status)}  ->  ${String(log.afterData.status)}`);
    }
    if (log.beforeData.name !== log.afterData.name && log.afterData.name !== undefined) {
      changes.push(`Renamed to "${String(log.afterData.name)}"`);
    }
    if (changes.length > 0) {
      return {
        title: `Updated ${entityLabel}  -  ${entityCode}`,
        detail: changes.join('  |  '),
      };
    }
  }

  return {
    title: `${log.action} ${entityLabel}  -  ${entityCode}`,
    detail: `Updated ${entityLabel.toLowerCase()} record`,
  };
};

const DEFAULT_FRAMEWORK: CapabilityFramework = {
  id: 'fw-lumina-v1',
  code: 'FW-LUMINA-V1',
  name: 'Lumina Tech Competency Framework',
  description: 'Default competency framework',
  version: '1.0',
  status: 'ACTIVE',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const VALID_QUARTERS: SkillQuarter[] = ['Q1', 'Q2', 'Q3', 'Q4'];
const MAX_CODE_LENGTH = 50;

const extractAlphanumericWords = (name: string): string[] =>
  name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toUpperCase()
    .split(/[^A-Z0-9]+/)
    .filter(Boolean);

const buildAutoGroupCode = (name: string, existingCodes: Set<string>): string => {
  const words = extractAlphanumericWords(name);
  if (words.length === 0) return '';
  const initials = words.map((w) => w[0]).join('');
  const base = `GRP-${initials}`.slice(0, MAX_CODE_LENGTH).replace(/-+$/, '');
  if (!existingCodes.has(base)) return base;
  let suffix = 2;
  while (existingCodes.has(`${base}-${suffix}`)) {
    suffix += 1;
  }
  return `${base}-${suffix}`.slice(0, MAX_CODE_LENGTH);
};

const extractGroupCodeSuffix = (groupCode: string): string => {
  const cleaned = groupCode
    .trim()
    .toUpperCase()
    .replace(/^GRP-/, '')
    .replace(/[^A-Z0-9-]+/g, '')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'SKILL';
};

const buildAutoSkillCode = (
  group: CatalogGroupItem | undefined,
  skillName: string,
  allSkillCodes: Set<string>,
): string => {
  if (!group || !skillName.trim()) return '';
  const groupSuffix = extractGroupCodeSuffix(group.code);
  const prefix = `SKL-${groupSuffix}-`;
  const escapedPrefix = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const seqRegex = new RegExp(`^${escapedPrefix}(\\d+)$`);

  let maxSeq = 0;
  for (const skill of group.skills) {
    const match = skill.code.trim().toUpperCase().match(seqRegex);
    if (match) {
      const parsed = Number(match[1]);
      if (Number.isInteger(parsed) && parsed > maxSeq) {
        maxSeq = parsed;
      }
    }
  }

  let nextSeq = maxSeq + 1;
  let candidate = `${prefix}${String(nextSeq).padStart(2, '0')}`;
  while (allSkillCodes.has(candidate)) {
    nextSeq += 1;
    candidate = `${prefix}${String(nextSeq).padStart(2, '0')}`;
  }
  return candidate.slice(0, MAX_CODE_LENGTH);
};

export default function FrameworkManagementPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const handledEditGroupIdRef = useRef<string | null>(null);

  const yearParam = Number(searchParams.get('year'));
  const quarterParam = searchParams.get('quarter') as SkillQuarter | null;
  const editGroupIdParam = searchParams.get('editGroupId');
  const returnToParam = searchParams.get('returnTo');
  const safeReturnTo =
    returnToParam && returnToParam.startsWith('/skill-dashboard/') ? returnToParam : null;

  const backToDashboardUrl = useMemo(() => {
    if (safeReturnTo) {
      return safeReturnTo;
    }
    if (
      Number.isInteger(yearParam) &&
      yearParam >= 1 &&
      yearParam <= 9999 &&
      quarterParam &&
      VALID_QUARTERS.includes(quarterParam)
    ) {
      return `/skill-dashboard?year=${yearParam}&quarter=${quarterParam}`;
    }
    return '/skill-dashboard';
  }, [safeReturnTo, yearParam, quarterParam]);

  const [activeTab, setActiveTab] = useState<'groups' | 'skills' | 'history'>('groups');
  const [frameworks, setFrameworks] = useState<CapabilityFramework[]>([]);
  const [selectedFrameworkId, setSelectedFrameworkId] = useState<string>('');
  const [catalogGroups, setCatalogGroups] = useState<CatalogGroupItem[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<string>('');
  const [skillGroupFilter, setSkillGroupFilter] = useState<string>('');
  const [isLoadingCatalog, setIsLoadingCatalog] = useState<boolean>(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [pendingStatusChange, setPendingStatusChange] = useState<PendingStatusChange | null>(null);

  // Audit Trail State (Tab 3)
  const [auditLogs, setAuditLogs] = useState<SkillAuditLogEntry[]>([]);
  const [auditSearchQuery, setAuditSearchQuery] = useState<string>('');
  const [auditEntityFilter, setAuditEntityFilter] = useState<string>('');
  const [isLoadingAudit, setIsLoadingAudit] = useState<boolean>(false);
  const [auditError, setAuditError] = useState<string | null>(null);

  // Framework Drawer State (SD-09)
  const [isFrameworkDrawerOpen, setIsFrameworkDrawerOpen] = useState<boolean>(false);
  const [editingFramework, setEditingFramework] = useState<CapabilityFramework | null>(null);
  const [fwCode, setFwCode] = useState<string>('');
  const [fwName, setFwName] = useState<string>('');
  const [fwVersion, setFwVersion] = useState<string>('');
  const [fwDescription, setFwDescription] = useState<string>('');
  const [fwStatus, setFwStatus] = useState<SkillDashboardStatus>('ACTIVE');
  const [fwFieldErrors, setFwFieldErrors] = useState<Record<string, string>>({});
  const [fwGeneralError, setFwGeneralError] = useState<string | null>(null);
  const [isFwSubmitting, setIsFwSubmitting] = useState<boolean>(false);

  // Capability Group Drawer State (SD-10)
  const [isGroupDrawerOpen, setIsGroupDrawerOpen] = useState<boolean>(false);
  const [editingGroup, setEditingGroup] = useState<CatalogGroupItem | null>(null);
  const [formCode, setFormCode] = useState<string>('');
  const [formName, setFormName] = useState<string>('');
  const [formDescription, setFormDescription] = useState<string>('');
  const [formTargetLevel, setFormTargetLevel] = useState<number | null>(null);
  const [formDisplayOrder, setFormDisplayOrder] = useState<string>('1');
  const [formStatus, setFormStatus] = useState<SkillDashboardStatus>('ACTIVE');
  const [formFieldErrors, setFormFieldErrors] = useState<Record<string, string>>({});
  const [formGeneralError, setFormGeneralError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const isGroupCodeManualRef = useRef<boolean>(false);
  const lastSuggestedGroupCodeRef = useRef<string>('');

  // Skill Drawer State (SD-11)
  const [isSkillDrawerOpen, setIsSkillDrawerOpen] = useState<boolean>(false);
  const [editingSkill, setEditingSkill] = useState<CatalogSkillItem | null>(null);
  const [formSkillGroupId, setFormSkillGroupId] = useState<string>('');
  const [formSkillCode, setFormSkillCode] = useState<string>('');
  const [formSkillName, setFormSkillName] = useState<string>('');
  const [formSkillDescription, setFormSkillDescription] = useState<string>('');
  const [formSkillTargetLevel, setFormSkillTargetLevel] = useState<number | null>(null);
  const [formSkillDisplayOrder, setFormSkillDisplayOrder] = useState<string>('1');
  const [formSkillStatus, setFormSkillStatus] = useState<SkillDashboardStatus>('ACTIVE');
  const [skillFieldErrors, setSkillFieldErrors] = useState<Record<string, string>>({});
  const [skillGeneralError, setSkillGeneralError] = useState<string | null>(null);
  const [isSkillSubmitting, setIsSkillSubmitting] = useState<boolean>(false);
  const isSkillCodeManualRef = useRef<boolean>(false);
  const lastSuggestedSkillCodeRef = useRef<string>('');

  const loadCatalog = useCallback(async () => {
    setIsLoadingCatalog(true);
    setCatalogError(null);
    try {
      const [fwRes, groupsRes] = await Promise.all([
        api.get<CapabilityFramework[]>('/api/skill-dashboard/frameworks').catch(() => ({ data: [] })),
        api.get<Array<CapabilityGroup & { skills?: Skill[] }>>('/api/skill-dashboard/groups'),
      ]);

      const fetchedFrameworks = Array.isArray(fwRes?.data) ? fwRes.data : [];
      setFrameworks(fetchedFrameworks);
      if (fetchedFrameworks.length > 0) {
        setSelectedFrameworkId((prev) => {
          if (prev && fetchedFrameworks.some((f) => f.id === prev)) return prev;
          return (
            fetchedFrameworks.find((f) => f.status === 'ACTIVE')?.id ??
            fetchedFrameworks[0].id
          );
        });
      }

      const rawGroups = Array.isArray(groupsRes?.data) ? groupsRes.data : [];
      const mappedGroups: CatalogGroupItem[] = rawGroups.map((g) => {
        const skills: CatalogSkillItem[] = Array.isArray(g.skills) ? g.skills : [];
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
          frameworkId: g.frameworkId,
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

      setCatalogGroups(mappedGroups);
      setSelectedGroupId((prev) => {
        if (prev && mappedGroups.some((g) => g.id === prev)) return prev;
        return mappedGroups[0]?.id ?? '';
      });
    } catch {
      setCatalogError('Unable to load Capability Framework & Groups from server.');
    } finally {
      setIsLoadingCatalog(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const loadAuditLogs = useCallback(async () => {
    setIsLoadingAudit(true);
    setAuditError(null);
    try {
      const res = await api.get<SkillAuditLogEntry[]>('/api/skill-dashboard/audit-logs');
      const logs = Array.isArray(res?.data) ? res.data : [];
      setAuditLogs(logs.filter((entry) => entry.entityType !== 'ASSESSMENT'));
    } catch {
      setAuditError('Unable to fetch audit history logs.');
    } finally {
      setIsLoadingAudit(false);
    }
  }, []);

  const filteredAuditLogs = useMemo(() => {
    const keyword = auditSearchQuery.trim().toLowerCase();
    return auditLogs.filter((log) => {
      if (auditEntityFilter) {
        if (auditEntityFilter === 'CAPABILITY') {
          if (log.entityType !== 'FRAMEWORK' && log.entityType !== 'GROUP') return false;
        } else if (log.entityType !== auditEntityFilter) {
          return false;
        }
      }
      if (!keyword) return true;
      const summary = getAuditSummary(log);
      const haystack = [
        summary.title,
        summary.detail,
        log.entityType,
        log.entityId,
        log.action,
        log.changedBy,
        log.year ? String(log.year) : '',
        log.quarter ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(keyword);
    });
  }, [auditLogs, auditEntityFilter, auditSearchQuery]);

  useEffect(() => {
    if (activeTab === 'history') {
      void loadAuditLogs();
    }
  }, [activeTab, loadAuditLogs]);

  const activeFramework = useMemo(() => {
    if (frameworks.length === 0) return DEFAULT_FRAMEWORK;
    return (
      frameworks.find((f) => f.id === selectedFrameworkId) ??
      frameworks.find((f) => f.status === 'ACTIVE') ??
      frameworks[0]
    );
  }, [frameworks, selectedFrameworkId]);

  const visibleGroups = useMemo(() => {
    if (frameworks.length <= 1 || !selectedFrameworkId) return catalogGroups;
    return catalogGroups.filter((g) => g.frameworkId === selectedFrameworkId);
  }, [catalogGroups, frameworks.length, selectedFrameworkId]);

  const [groupsSort, setGroupsSort] = useState<
    TableSortConfig<'displayOrder' | 'code' | 'name' | 'targetLevel' | 'skillsCount' | 'status'>
  >({ key: null, direction: 'asc' });
  const [groupSkillsSort, setGroupSkillsSort] = useState<
    TableSortConfig<'displayOrder' | 'code' | 'name' | 'targetLevel' | 'status'>
  >({ key: null, direction: 'asc' });
  const [skillsTabSort, setSkillsTabSort] = useState<
    TableSortConfig<'displayOrder' | 'code' | 'name' | 'parentGroupName' | 'targetLevel' | 'status'>
  >({ key: null, direction: 'asc' });

  const renderSortIcon = <K extends string>(config: TableSortConfig<K>, key: K) => {
    if (config.key !== key) return null;
    return (
      <span className="text-blue-500 shrink-0 inline-flex items-center">
        {config.direction === 'asc' ? (
          <ChevronUp size={14} strokeWidth={3} />
        ) : (
          <ChevronDown size={14} strokeWidth={3} />
        )}
      </span>
    );
  };

  const sortedGroups = useMemo(
    () =>
      [...visibleGroups].sort(
        (a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name),
      ),
    [visibleGroups],
  );

  const displayedGroups = useMemo(() => {
    if (!groupsSort.key) return sortedGroups;
    const key = groupsSort.key;
    return [...sortedGroups].sort((a, b) => {
      if (key === 'skillsCount') {
        return compareSortValues(a.skills.length, b.skills.length, groupsSort.direction);
      }
      return compareSortValues(a[key], b[key], groupsSort.direction);
    });
  }, [sortedGroups, groupsSort]);

  const selectedGroup = useMemo(() => {
    return sortedGroups.find((g) => g.id === selectedGroupId) ?? sortedGroups[0] ?? null;
  }, [sortedGroups, selectedGroupId]);

  const sortedGroupSkills = useMemo(() => {
    if (!selectedGroup) return [];
    const base = [...selectedGroup.skills].sort(
      (a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name),
    );
    if (!groupSkillsSort.key) return base;
    const key = groupSkillsSort.key;
    return [...base].sort((a, b) => compareSortValues(a[key], b[key], groupSkillsSort.direction));
  }, [selectedGroup, groupSkillsSort]);

  const tabSkillsList = useMemo(() => {
    const base = !skillGroupFilter
      ? sortedGroups.flatMap((group) =>
          [...group.skills]
            .sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name))
            .map((skill) => ({
              ...skill,
              parentGroupId: group.id,
              parentGroupName: group.name,
              parentGroupCode: group.code,
            })),
        )
      : (() => {
          const targetGroup = sortedGroups.find((g) => g.id === skillGroupFilter);
          if (!targetGroup) return [];
          return [...targetGroup.skills]
            .sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name))
            .map((skill) => ({
              ...skill,
              parentGroupId: targetGroup.id,
              parentGroupName: targetGroup.name,
              parentGroupCode: targetGroup.code,
            }));
        })();

    if (!skillsTabSort.key) return base;
    const key = skillsTabSort.key;
    return [...base].sort((a, b) => compareSortValues(a[key], b[key], skillsTabSort.direction));
  }, [sortedGroups, skillGroupFilter, skillsTabSort]);

  const handleOpenAddFramework = () => {
    setEditingFramework(null);
    setFwCode('');
    setFwName('');
    setFwVersion('1.0');
    setFwDescription('');
    setFwStatus('ACTIVE');
    setFwFieldErrors({});
    setFwGeneralError(null);
    setIsFrameworkDrawerOpen(true);
  };

  const handleOpenEditFramework = (fw: CapabilityFramework) => {
    setEditingFramework(fw);
    setFwCode(fw.code);
    setFwName(fw.name);
    setFwVersion(fw.version ?? '');
    setFwDescription(fw.description ?? '');
    setFwStatus(fw.status);
    setFwFieldErrors({});
    setFwGeneralError(null);
    setIsFrameworkDrawerOpen(true);
  };

  const handleCloseFrameworkDrawer = () => {
    setIsFrameworkDrawerOpen(false);
    setEditingFramework(null);
    setFwFieldErrors({});
    setFwGeneralError(null);
  };

  const handleFrameworkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors: Record<string, string> = {};
    const trimmedCode = fwCode.trim().toUpperCase();
    const trimmedName = fwName.trim();
    const trimmedVersion = fwVersion.trim();

    if (!trimmedCode) errors.code = 'Framework Code is required';
    else if (trimmedCode.length > 50) errors.code = 'Framework Code must not exceed 50 characters';

    if (!trimmedName) errors.name = 'Framework Name is required';
    else if (trimmedName.length > 150) errors.name = 'Framework Name must not exceed 150 characters';

    if (trimmedVersion.length > 30) errors.version = 'Version must not exceed 30 characters';
    if (fwDescription.length > 500) errors.description = 'Description must not exceed 500 characters';

    setFwFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setIsFwSubmitting(true);
    setFwGeneralError(null);

    try {
      const payload = {
        code: trimmedCode,
        name: trimmedName,
        version: trimmedVersion || null,
        description: fwDescription.trim() || null,
        status: fwStatus,
      };

      if (editingFramework) {
        const res = await api.patch<CapabilityFramework>(
          `/api/skill-dashboard/frameworks/${editingFramework.id}`,
          payload,
        );
        const updated = res.data;
        setFrameworks((prev) => prev.map((f) => (f.id === editingFramework.id ? updated : f)));
        toast.success('Capability Framework updated successfully');
      } else {
        const res = await api.post<CapabilityFramework>('/api/skill-dashboard/frameworks', payload);
        const created = res.data;
        setFrameworks((prev) => [created, ...prev]);
        setSelectedFrameworkId(created.id);
        toast.success('Capability Framework created successfully');
      }
      handleCloseFrameworkDrawer();
      if (activeTab === 'history') void loadAuditLogs();
    } catch (err: unknown) {
      const apiErr = err as {
        response?: { data?: { error?: { message?: string; details?: Array<{ path: string; message: string }> } } };
        message?: string;
      };
      const apiData = apiErr?.response?.data?.error;
      if (apiData?.details && Array.isArray(apiData.details)) {
        const mapped: Record<string, string> = {};
        apiData.details.forEach((d) => {
          if (d.path) mapped[d.path] = d.message;
        });
        setFwFieldErrors(mapped);
      }
      setFwGeneralError(apiData?.message || apiErr?.message || 'Failed to save Capability Framework.');
    } finally {
      setIsFwSubmitting(false);
    }
  };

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
    isGroupCodeManualRef.current = false;
    lastSuggestedGroupCodeRef.current = '';
    setIsGroupDrawerOpen(true);
  };

  const handleOpenEditGroup = useCallback((group: CatalogGroupItem) => {
    setEditingGroup(group);
    setFormCode(group.code);
    setFormName(group.name);
    setFormDescription(group.description || '');
    setFormTargetLevel(group.targetLevel ?? null);
    setFormDisplayOrder(String(group.displayOrder));
    setFormStatus(group.status);
    setFormFieldErrors({});
    setFormGeneralError(null);
    isGroupCodeManualRef.current = true;
    lastSuggestedGroupCodeRef.current = '';
    setIsGroupDrawerOpen(true);
  }, []);

  useEffect(() => {
    if (!editGroupIdParam) {
      handledEditGroupIdRef.current = null;
      return;
    }
    if (catalogGroups.length === 0 || handledEditGroupIdRef.current === editGroupIdParam) {
      return;
    }
    const match = catalogGroups.find((g) => g.id === editGroupIdParam);
    if (match) {
      handledEditGroupIdRef.current = editGroupIdParam;
      setSelectedGroupId(match.id);
      handleOpenEditGroup(match);
    }
  }, [editGroupIdParam, catalogGroups, handleOpenEditGroup]);

  const handleCloseGroupDrawer = () => {
    setIsGroupDrawerOpen(false);
    setEditingGroup(null);
    setFormFieldErrors({});
    setFormGeneralError(null);
    isGroupCodeManualRef.current = false;
    lastSuggestedGroupCodeRef.current = '';
    if (safeReturnTo) {
      navigate(safeReturnTo);
      return;
    }
    if (searchParams.has('editGroupId')) {
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('editGroupId');
      setSearchParams(nextParams, { replace: true });
    }
  };

  const handleGroupNameChange = (nextName: string) => {
    setFormName(nextName);
    if (editingGroup) return;
    const existingGroupCodes = new Set(
      catalogGroups.map((g) => g.code.trim().toUpperCase()),
    );
    const suggested = buildAutoGroupCode(nextName, existingGroupCodes);
    setFormCode(suggested);
    lastSuggestedGroupCodeRef.current = suggested;
  };

  const handleOpenAddSkill = (defaultGroupId?: string) => {
    const targetGroupId =
      defaultGroupId || selectedGroup?.id || sortedGroups[0]?.id || catalogGroups[0]?.id || '';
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
    isSkillCodeManualRef.current = false;
    lastSuggestedSkillCodeRef.current = '';
    setIsSkillDrawerOpen(true);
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
    isSkillCodeManualRef.current = true;
    lastSuggestedSkillCodeRef.current = '';
    setIsSkillDrawerOpen(true);
  };

  const handleCloseSkillDrawer = () => {
    setIsSkillDrawerOpen(false);
    setEditingSkill(null);
    setSkillFieldErrors({});
    setSkillGeneralError(null);
    isSkillCodeManualRef.current = false;
    lastSuggestedSkillCodeRef.current = '';
  };

  const computeAutoSkillCode = (targetGroupId: string, nextName: string): string => {
    const parentGroup = catalogGroups.find((g) => g.id === targetGroupId);
    const allSkillCodes = new Set(
      catalogGroups.flatMap((g) => g.skills.map((s) => s.code.trim().toUpperCase())),
    );
    return buildAutoSkillCode(parentGroup, nextName, allSkillCodes);
  };

  const handleSkillGroupChange = (nextGroupId: string) => {
    setFormSkillGroupId(nextGroupId);
    if (editingSkill) return;
    const parentGroup = catalogGroups.find((g) => g.id === nextGroupId);
    const maxOrder = parentGroup
      ? parentGroup.skills.reduce((max, s) => Math.max(max, s.displayOrder), 0)
      : 0;
    setFormSkillDisplayOrder(String(maxOrder + 1));
    const suggested = computeAutoSkillCode(nextGroupId, formSkillName);
    setFormSkillCode(suggested);
    lastSuggestedSkillCodeRef.current = suggested;
  };

  const handleSkillNameChange = (nextName: string) => {
    setFormSkillName(nextName);
    if (editingSkill) return;
    const suggested = computeAutoSkillCode(formSkillGroupId, nextName);
    setFormSkillCode(suggested);
    lastSuggestedSkillCodeRef.current = suggested;
  };

  const handleGroupFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors: Record<string, string> = {};
    const trimmedCode = formCode.trim().toUpperCase();
    const trimmedName = formName.trim();

    if (!trimmedCode) errors.code = 'Group Code is required';
    else if (trimmedCode.length > 50) errors.code = 'Group Code must not exceed 50 characters';

    if (!trimmedName) errors.name = 'Group Name is required';
    else if (trimmedName.length > 150) errors.name = 'Group Name must not exceed 150 characters';

    if (formTargetLevel !== null) {
      if (!Number.isInteger(formTargetLevel) || formTargetLevel < 0 || formTargetLevel > 5) {
        errors.targetLevel = 'Target Level must be an integer between 0 and 5, or Auto.';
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
          patchPayload,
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
              : g,
          ),
        );
        toast.success('Capability Group updated successfully');
      } else {
        const postPayload = {
          frameworkId: activeFramework.id,
          code: trimmedCode,
          name: trimmedName,
          description: formDescription.trim() || null,
          targetLevel: formTargetLevel,
          status: formStatus,
          displayOrder: Number(formDisplayOrder),
        };

        const res = await api.post<CapabilityGroup>('/api/skill-dashboard/groups', postPayload);
        const createdGroup = res?.data;

        const newItem: CatalogGroupItem = {
          id: createdGroup?.id || `grp-${Date.now()}`,
          frameworkId: createdGroup?.frameworkId || postPayload.frameworkId,
          code: createdGroup?.code || postPayload.code,
          name: createdGroup?.name || postPayload.name,
          description: createdGroup?.description ?? postPayload.description,
          targetLevel: createdGroup?.targetLevel ?? postPayload.targetLevel,
          status: createdGroup?.status || postPayload.status,
          displayOrder: createdGroup?.displayOrder ?? postPayload.displayOrder,
          skillsSummaryLabel: '0',
          skills: [],
        };

        setCatalogGroups((prev) => [...prev, newItem]);
        setSelectedGroupId(newItem.id);
        toast.success('Capability Group created successfully');
      }

      handleCloseGroupDrawer();
      if (activeTab === 'history') void loadAuditLogs();
    } catch (err: unknown) {
      const apiErr = err as {
        response?: { data?: { error?: { message?: string; details?: Array<{ path: string; message: string }> } } };
        message?: string;
      };
      const apiData = apiErr?.response?.data?.error;
      if (apiData?.details && Array.isArray(apiData.details)) {
        const mapped: Record<string, string> = {};
        apiData.details.forEach((d) => {
          if (d.path) mapped[d.path] = d.message;
        });
        setFormFieldErrors(mapped);
      }
      setFormGeneralError(
        apiData?.message || apiErr?.message || 'Failed to save Capability Group.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSkillFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors: Record<string, string> = {};
    const trimmedCode = formSkillCode.trim().toUpperCase();
    const trimmedName = formSkillName.trim();

    if (!formSkillGroupId) errors.groupId = 'Parent Capability Group is required';

    if (!trimmedCode) errors.code = 'Skill Code is required';
    else if (trimmedCode.length > 50) errors.code = 'Skill Code must not exceed 50 characters';
    else {
      const isDuplicate = visibleGroups.some((g) =>
        g.skills.some(
          (s) =>
            s.code.toUpperCase() === trimmedCode &&
            (!editingSkill || s.id !== editingSkill.id),
        ),
      );
      if (isDuplicate) {
        errors.code = `Skill code '${trimmedCode}' already exists in this framework.`;
      }
    }

    if (!trimmedName) errors.name = 'Technical Skill Name is required';
    else if (trimmedName.length > 150) errors.name = 'Skill Name must not exceed 150 characters';

    if (formSkillTargetLevel !== null) {
      if (
        !Number.isInteger(formSkillTargetLevel) ||
        formSkillTargetLevel < 0 ||
        formSkillTargetLevel > 5
      ) {
        errors.targetLevel = 'Target Level must be an integer between 0 and 5, or None.';
      }
    }

    const orderNum = Number(formSkillDisplayOrder);
    if (
      formSkillDisplayOrder === '' ||
      isNaN(orderNum) ||
      !Number.isInteger(orderNum) ||
      orderNum < 0
    ) {
      errors.displayOrder = 'Column Order must be a non-negative integer';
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
          patchPayload,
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
                : s,
            );
            const activeCount = updatedSkills.filter((s) => s.status === 'ACTIVE').length;
            const inactiveCount = updatedSkills.filter((s) => s.status === 'INACTIVE').length;
            return {
              ...g,
              skillsSummaryLabel:
                inactiveCount > 0 ? `${activeCount} active / ${inactiveCount} inactive` : `${activeCount}`,
              skills: updatedSkills,
            };
          }),
        );
        toast.success('Skill updated successfully');
      } else {
        const postPayload = {
          groupId: formSkillGroupId,
          code: trimmedCode,
          name: trimmedName,
          description: formSkillDescription.trim() || null,
          targetLevel: formSkillTargetLevel,
          status: formSkillStatus,
          displayOrder: Number(formSkillDisplayOrder),
        };

        const res = await api.post<Skill>('/api/skill-dashboard/skills', postPayload);
        const createdSkill = res?.data;

        const newSkillItem: CatalogSkillItem = {
          id: createdSkill?.id || `sk-${Date.now()}`,
          groupId: createdSkill?.groupId || postPayload.groupId,
          code: createdSkill?.code || postPayload.code,
          name: createdSkill?.name || postPayload.name,
          description: createdSkill?.description ?? postPayload.description,
          targetLevel: createdSkill?.targetLevel ?? postPayload.targetLevel,
          status: createdSkill?.status || postPayload.status,
          displayOrder: createdSkill?.displayOrder ?? postPayload.displayOrder,
          createdAt: createdSkill?.createdAt || new Date().toISOString(),
          updatedAt: createdSkill?.updatedAt || new Date().toISOString(),
        };

        setCatalogGroups((prev) =>
          prev.map((g) => {
            if (g.id !== postPayload.groupId) return g;
            const updatedSkills = [...g.skills, newSkillItem];
            const activeCount = updatedSkills.filter((s) => s.status === 'ACTIVE').length;
            const inactiveCount = updatedSkills.filter((s) => s.status === 'INACTIVE').length;
            return {
              ...g,
              skillsSummaryLabel:
                inactiveCount > 0 ? `${activeCount} active / ${inactiveCount} inactive` : `${activeCount}`,
              skills: updatedSkills,
            };
          }),
        );
        toast.success('Skill created successfully');
      }

      handleCloseSkillDrawer();
      if (activeTab === 'history') void loadAuditLogs();
    } catch (err: unknown) {
      const apiErr = err as {
        response?: { data?: { error?: { message?: string; details?: Array<{ path: string; message: string }> } } };
        message?: string;
      };
      const apiData = apiErr?.response?.data?.error;
      if (apiData?.details && Array.isArray(apiData.details)) {
        const mapped: Record<string, string> = {};
        apiData.details.forEach((d) => {
          if (d.path) mapped[d.path] = d.message;
        });
        setSkillFieldErrors(mapped);
      }
      setSkillGeneralError(apiData?.message || apiErr?.message || 'Failed to save Skill.');
    } finally {
      setIsSkillSubmitting(false);
    }
  };

  const requestToggleGroupStatus = (group: CatalogGroupItem) => {
    const nextStatus: SkillDashboardStatus = group.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    setPendingStatusChange({
      entityType: 'GROUP',
      groupId: group.id,
      name: group.name,
      code: group.code,
      currentStatus: group.status,
      nextStatus,
    });
  };

  const requestToggleSkillStatus = (groupId: string, skill: CatalogSkillItem) => {
    const nextStatus: SkillDashboardStatus = skill.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    setPendingStatusChange({
      entityType: 'SKILL',
      groupId,
      skillId: skill.id,
      name: skill.name,
      code: skill.code,
      currentStatus: skill.status,
      nextStatus,
    });
  };

  const handleConfirmStatusChange = async () => {
    if (!pendingStatusChange) return;
    const {
      entityType,
      groupId: targetGroupId,
      skillId: targetSkillId,
      nextStatus,
    } = pendingStatusChange;

    try {
      if (entityType === 'GROUP') {
        await api.patch(`/api/skill-dashboard/groups/${targetGroupId}`, {
          status: nextStatus,
        });
        setCatalogGroups((prev) =>
          prev.map((g) => (g.id === targetGroupId ? { ...g, status: nextStatus } : g)),
        );
        toast.success(`Capability Group ${nextStatus === 'ACTIVE' ? 'enabled' : 'disabled'}`);
      } else if (entityType === 'SKILL' && targetSkillId) {
        await api.patch(`/api/skill-dashboard/skills/${targetSkillId}`, {
          status: nextStatus,
        });
        setCatalogGroups((prev) =>
          prev.map((g) => {
            if (g.id !== targetGroupId) return g;
            const updatedSkills = g.skills.map((s) =>
              s.id === targetSkillId ? { ...s, status: nextStatus } : s,
            );
            const activeCount = updatedSkills.filter((s) => s.status === 'ACTIVE').length;
            const inactiveCount = updatedSkills.filter((s) => s.status === 'INACTIVE').length;
            return {
              ...g,
              skillsSummaryLabel:
                inactiveCount > 0
                  ? `${activeCount} active / ${inactiveCount} inactive`
                  : `${activeCount}`,
              skills: updatedSkills,
            };
          }),
        );
        toast.success(`Skill ${nextStatus === 'ACTIVE' ? 'enabled' : 'disabled'}`);
      }
      if (activeTab === 'history') void loadAuditLogs();
    } catch {
      toast.error('Failed to update status');
    } finally {
      setPendingStatusChange(null);
    }
  };

  return (
    <div data-testid="framework-management-page" className="space-y-4 max-w-[1400px]">
      {/* Top Back Navigation (Consistent with CapabilityGroupDetailPage) */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          data-testid="back-to-skill-dashboard-button"
          onClick={() => navigate(backToDashboardUrl)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-600 hover:text-indigo-600 transition-colors cursor-pointer"
        >
          <ArrowLeft size={14} />
          <span>Back to Skill Dashboard</span>
        </button>
      </div>

      {/* Main Full-Page Workspace Card */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-2xs p-6 space-y-5">

        {/* Header Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          {/* Title */}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1
                id="framework-management-title"
                data-testid="framework-management-title"
                className="text-xl font-bold text-gray-900"
              >
                Capability Framework &amp; Skill Catalog Management
              </h1>

              <span
                data-testid="active-framework-badge"
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${activeFramework.status === 'ACTIVE'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-gray-100 text-gray-600 border-gray-300'
                  }`}
              >
                {activeFramework.code} ({activeFramework.status})
              </span>
            </div>

            <p className="text-xs text-gray-500 mt-1">
              Only the Active Framework can be used for new assessments  |  Hard deletion is disabled
              for skills with historical records.
            </p>
          </div>
          {/* Action Buttons */}
          <div className="ml-auto flex flex-wrap items-center justify-end gap-2.5 shrink-0">
            {frameworks.length > 0 && (
              <div className="flex items-center gap-1.5">
                <select
                  aria-label="Select Framework"
                  data-testid="framework-selector"
                  value={activeFramework.id}
                  onChange={(e) => setSelectedFrameworkId(e.target.value)}
                  className="px-3 py-2 text-xs font-semibold rounded-lg border border-gray-300 bg-white text-gray-800 cursor-pointer"
                >
                  {frameworks.map((fw) => (
                    <option key={fw.id} value={fw.id}>
                      {fw.name} ({fw.status})
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  data-testid="edit-framework-button"
                  onClick={() => handleOpenEditFramework(activeFramework)}
                  className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-gray-300 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
                  title="Edit selected Framework"
                >
                  <Edit3 size={13} />
                </button>
              </div>
            )}

            <button
              type="button"
              data-testid="add-framework-button"
              onClick={handleOpenAddFramework}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-300 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors cursor-pointer shadow-2xs"
            >
              <Plus size={14} />
              <span>Add Framework</span>
            </button>
          </div>
        </div>

        {catalogError && (
          <div
            data-testid="catalog-load-error"
            className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl flex items-start gap-2"
          >
            <AlertTriangle size={16} className="shrink-0 mt-0.5 text-red-600" />
            <span>{catalogError}</span>
          </div>
        )}

        {/* Tab Navigation Bar + Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <button
              type="button"
              data-testid="tab-capability-groups"
              onClick={() => setActiveTab('groups')}
              className={`px-4 py-2.5 border-b-2 transition-colors cursor-pointer ${activeTab === 'groups'
                ? 'border-indigo-600 text-indigo-600 font-bold'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
            >
              1. Capability Groups
            </button>

            <button
              type="button"
              data-testid="tab-skills"
              onClick={() => {
                setActiveTab('skills');
                if (selectedGroup?.id) {
                  setSkillGroupFilter(selectedGroup.id);
                }
              }}
              className={`px-4 py-2.5 border-b-2 transition-colors cursor-pointer ${activeTab === 'skills'
                ? 'border-indigo-600 text-indigo-600 font-bold'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
            >
              2. Skills
            </button>

            <button
              type="button"
              data-testid="tab-change-history"
              onClick={() => setActiveTab('history')}
              className={`px-4 py-2.5 border-b-2 transition-colors cursor-pointer ${activeTab === 'history'
                ? 'border-indigo-600 text-indigo-600 font-bold'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
            >
              <span>📜 Change History</span>
            </button>
          </div>

          <div className="flex items-center gap-2 py-2">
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
                  activeTab === 'skills' && skillGroupFilter
                    ? skillGroupFilter
                    : selectedGroup?.id || sortedGroups[0]?.id || catalogGroups[0]?.id || '';
                handleOpenAddSkill(targetGroupId);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors cursor-pointer shadow-2xs"
            >
              <Plus size={14} />
              <span>Add New Skill</span>
            </button>
          </div>
        </div>


        {/* TAB 1 CONTENT: Capability Groups & Skills in Selected Group */}
        {activeTab === 'groups' && (
          <div data-testid="tab-groups-content" className="space-y-6">
            <div className="space-y-2.5">
              <h2 className="text-xs font-bold text-gray-900">1. Capability Groups in Framework</h2>

              <div className="rounded-xl border border-gray-200 overflow-x-auto bg-white">
                <table
                  data-testid="framework-groups-table"
                  className="min-w-full divide-y divide-gray-100 text-left text-xs"
                >
                  <thead className="bg-gray-50/80 border-b border-gray-200">
                    <tr>
                      <th
                        onClick={() => setGroupsSort((prev) => nextSortConfig(prev, 'displayOrder'))}
                        className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider w-20 cursor-pointer select-none hover:bg-gray-200/50 transition-colors"
                      >
                        <div className="inline-flex items-center gap-1">
                          <span>ORDER</span>
                          {renderSortIcon(groupsSort, 'displayOrder')}
                        </div>
                      </th>
                      <th
                        onClick={() => setGroupsSort((prev) => nextSortConfig(prev, 'code'))}
                        className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider w-36 cursor-pointer select-none hover:bg-gray-200/50 transition-colors"
                      >
                        <div className="inline-flex items-center gap-1">
                          <span>GROUP CODE</span>
                          {renderSortIcon(groupsSort, 'code')}
                        </div>
                      </th>
                      <th
                        onClick={() => setGroupsSort((prev) => nextSortConfig(prev, 'name'))}
                        className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider cursor-pointer select-none hover:bg-gray-200/50 transition-colors"
                      >
                        <div className="inline-flex items-center gap-1">
                          <span>CAPABILITY GROUP NAME</span>
                          {renderSortIcon(groupsSort, 'name')}
                        </div>
                      </th>
                      <th
                        onClick={() => setGroupsSort((prev) => nextSortConfig(prev, 'targetLevel'))}
                        className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider text-right w-36 cursor-pointer select-none hover:bg-gray-200/50 transition-colors"
                      >
                        <div className="inline-flex items-center justify-end gap-1">
                          <span>TARGET LEVEL</span>
                          {renderSortIcon(groupsSort, 'targetLevel')}
                        </div>
                      </th>
                      <th
                        onClick={() => setGroupsSort((prev) => nextSortConfig(prev, 'skillsCount'))}
                        className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider text-center w-44 cursor-pointer select-none hover:bg-gray-200/50 transition-colors"
                      >
                        <div className="inline-flex items-center justify-center gap-1">
                          <span>SKILLS</span>
                          {renderSortIcon(groupsSort, 'skillsCount')}
                        </div>
                      </th>
                      <th
                        onClick={() => setGroupsSort((prev) => nextSortConfig(prev, 'status'))}
                        className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider text-center w-28 cursor-pointer select-none hover:bg-gray-200/50 transition-colors"
                      >
                        <div className="inline-flex items-center justify-center gap-1">
                          <span>STATUS</span>
                          {renderSortIcon(groupsSort, 'status')}
                        </div>
                      </th>
                      <th className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider text-right w-36">
                        ACTIONS
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 bg-white">
                    {isLoadingCatalog ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-gray-500">
                          Loading capability groups...
                        </td>
                      </tr>
                    ) : displayedGroups.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-gray-500">
                          No capability groups found in this framework.
                        </td>
                      </tr>
                    ) : (
                      displayedGroups.map((group) => {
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
                              <span className="mx-1 text-indigo-400"> | </span>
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
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="space-y-2.5">
              <h2 data-testid="catalog-skills-section-title" className="text-xs font-bold text-gray-900">
                2. Skills in &ldquo;{selectedGroup?.name || 'Capability Group'}&rdquo;
              </h2>

              <div className="rounded-xl border border-gray-200 overflow-x-auto bg-white">
                <table
                  data-testid="framework-skills-table"
                  className="min-w-full divide-y divide-gray-100 text-left text-xs"
                >
                  <thead className="bg-gray-50/80 border-b border-gray-200">
                    <tr>
                      <th
                        onClick={() => setGroupSkillsSort((prev) => nextSortConfig(prev, 'displayOrder'))}
                        className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider w-20 cursor-pointer select-none hover:bg-gray-200/50 transition-colors"
                      >
                        <div className="inline-flex items-center gap-1">
                          <span>ORDER</span>
                          {renderSortIcon(groupSkillsSort, 'displayOrder')}
                        </div>
                      </th>
                      <th
                        onClick={() => setGroupSkillsSort((prev) => nextSortConfig(prev, 'code'))}
                        className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider w-36 cursor-pointer select-none hover:bg-gray-200/50 transition-colors"
                      >
                        <div className="inline-flex items-center gap-1">
                          <span>SKILL CODE</span>
                          {renderSortIcon(groupSkillsSort, 'code')}
                        </div>
                      </th>
                      <th
                        onClick={() => setGroupSkillsSort((prev) => nextSortConfig(prev, 'name'))}
                        className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider w-56 cursor-pointer select-none hover:bg-gray-200/50 transition-colors"
                      >
                        <div className="inline-flex items-center gap-1">
                          <span>SKILL NAME</span>
                          {renderSortIcon(groupSkillsSort, 'name')}
                        </div>
                      </th>
                      <th
                        onClick={() => setGroupSkillsSort((prev) => nextSortConfig(prev, 'targetLevel'))}
                        className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider text-right w-32 cursor-pointer select-none hover:bg-gray-200/50 transition-colors"
                      >
                        <div className="inline-flex items-center justify-end gap-1">
                          <span>SKILL TARGET</span>
                          {renderSortIcon(groupSkillsSort, 'targetLevel')}
                        </div>
                      </th>
                      <th
                        onClick={() => setGroupSkillsSort((prev) => nextSortConfig(prev, 'status'))}
                        className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider text-center w-28 cursor-pointer select-none hover:bg-gray-200/50 transition-colors"
                      >
                        <div className="inline-flex items-center justify-center gap-1">
                          <span>STATUS</span>
                          {renderSortIcon(groupSkillsSort, 'status')}
                        </div>
                      </th>
                      <th className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                        HISTORY PRESERVATION RULE
                      </th>
                      <th className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider text-right w-36">
                        ACTIONS
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 bg-white">
                    {sortedGroupSkills.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-6 text-center text-gray-500 text-xs">
                          No skills configured in this capability group.
                        </td>
                      </tr>
                    ) : (
                      sortedGroupSkills.map((skill) => {
                        const isActive = skill.status === 'ACTIVE';
                        return (
                          <tr
                            key={skill.id}
                            data-testid={`catalog-skill-row-${skill.id}`}
                            className={isActive ? 'bg-white' : 'bg-gray-50/70'}
                          >
                            <td className="py-3.5 px-4 font-mono text-gray-600">#{skill.displayOrder}</td>
                            <td className="py-3.5 px-4 font-mono text-gray-600">{skill.code}</td>
                            <td className="py-3.5 px-4 font-bold text-gray-900">{skill.name}</td>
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
                            <td className="py-3.5 px-4 text-[11px]">
                              {isActive ? (
                                <span className="text-gray-500">Active for new assessments</span>
                              ) : (
                                <span className="text-amber-700 flex items-center gap-1.5">
                                  <AlertTriangle size={13} className="shrink-0 text-amber-600" />
                                  <span>
                                    {skill.historicalNote ||
                                      'Hard delete blocked; hidden from new forms while preserving history.'}
                                  </span>
                                </span>
                              )}
                            </td>
                            <td className="py-3.5 px-4 text-right font-semibold text-indigo-600">
                              {isActive ? (
                                <>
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
                                  <span className="mx-1 text-indigo-400"> | </span>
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
                                </>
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
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2 CONTENT: Skills Management */}
        {activeTab === 'skills' && (
          <div data-testid="tab-skills-content" className="space-y-4">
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

            <div className="rounded-xl border border-gray-200 overflow-x-auto bg-white">
              <table
                data-testid="skills-tab-table"
                className="min-w-full divide-y divide-gray-100 text-left text-xs"
              >
                <thead className="bg-gray-50/80 border-b border-gray-200">
                  <tr>
                    <th
                      onClick={() => setSkillsTabSort((prev) => nextSortConfig(prev, 'displayOrder'))}
                      className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider w-20 cursor-pointer select-none hover:bg-gray-200/50 transition-colors"
                    >
                      <div className="inline-flex items-center gap-1">
                        <span>ORDER</span>
                        {renderSortIcon(skillsTabSort, 'displayOrder')}
                      </div>
                    </th>
                    <th
                      onClick={() => setSkillsTabSort((prev) => nextSortConfig(prev, 'code'))}
                      className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider w-36 cursor-pointer select-none hover:bg-gray-200/50 transition-colors"
                    >
                      <div className="inline-flex items-center gap-1">
                        <span>SKILL CODE</span>
                        {renderSortIcon(skillsTabSort, 'code')}
                      </div>
                    </th>
                    <th
                      onClick={() => setSkillsTabSort((prev) => nextSortConfig(prev, 'name'))}
                      className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider w-56 cursor-pointer select-none hover:bg-gray-200/50 transition-colors"
                    >
                      <div className="inline-flex items-center gap-1">
                        <span>SKILL NAME</span>
                        {renderSortIcon(skillsTabSort, 'name')}
                      </div>
                    </th>
                    <th
                      onClick={() => setSkillsTabSort((prev) => nextSortConfig(prev, 'parentGroupName'))}
                      className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider w-48 cursor-pointer select-none hover:bg-gray-200/50 transition-colors"
                    >
                      <div className="inline-flex items-center gap-1">
                        <span>CAPABILITY GROUP</span>
                        {renderSortIcon(skillsTabSort, 'parentGroupName')}
                      </div>
                    </th>
                    <th
                      onClick={() => setSkillsTabSort((prev) => nextSortConfig(prev, 'targetLevel'))}
                      className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider text-right w-32 cursor-pointer select-none hover:bg-gray-200/50 transition-colors"
                    >
                      <div className="inline-flex items-center justify-end gap-1">
                        <span>TARGET LEVEL</span>
                        {renderSortIcon(skillsTabSort, 'targetLevel')}
                      </div>
                    </th>
                    <th
                      onClick={() => setSkillsTabSort((prev) => nextSortConfig(prev, 'status'))}
                      className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider text-center w-28 cursor-pointer select-none hover:bg-gray-200/50 transition-colors"
                    >
                      <div className="inline-flex items-center justify-center gap-1">
                        <span>STATUS</span>
                        {renderSortIcon(skillsTabSort, 'status')}
                      </div>
                    </th>
                    <th className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                      HISTORY PRESERVATION RULE
                    </th>
                    <th className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider text-right w-36">
                      ACTIONS
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 bg-white">
                  {tabSkillsList.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-6 text-center text-gray-500 text-xs">
                        No skills in this capability group.
                      </td>
                    </tr>
                  ) : (
                    tabSkillsList.map((skill) => {
                      const isActive = skill.status === 'ACTIVE';
                      return (
                        <tr
                          key={`${skill.parentGroupId}-${skill.id}`}
                          data-testid={`skills-tab-row-${skill.id}`}
                        >
                          <td className="py-3.5 px-4 font-mono text-gray-600">#{skill.displayOrder}</td>
                          <td className="py-3.5 px-4 font-mono text-gray-600">{skill.code}</td>
                          <td className="py-3.5 px-4 font-bold text-gray-900">{skill.name}</td>
                          <td
                            data-testid={`skills-tab-group-${skill.id}`}
                            className="py-3.5 px-4 text-gray-700 font-medium"
                          >
                            {skill.parentGroupName}
                          </td>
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
                          <td className="py-3.5 px-4 text-[11px]">
                            {isActive ? (
                              <span className="text-gray-500">Active for new assessments</span>
                            ) : (
                              <span className="text-amber-700 flex items-center gap-1.5">
                                <AlertTriangle size={13} className="shrink-0 text-amber-600" />
                                <span>
                                  {skill.historicalNote ||
                                    'Hard delete blocked; hidden from new forms while preserving history.'}
                                </span>
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right font-semibold text-indigo-600">
                            {isActive ? (
                              <>
                                <button
                                  type="button"
                                  data-testid={`skill-tab-edit-btn-${skill.id}`}
                                  onClick={() => handleOpenEditSkill(skill, skill.parentGroupId)}
                                  className="hover:text-indigo-800 hover:underline cursor-pointer"
                                >
                                  Edit
                                </button>
                                <span className="mx-1 text-indigo-400"> | </span>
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
                              </>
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
            <div className="rounded-xl border border-gray-200 bg-white overflow-hidden">
              <div className="px-5 py-3.5 border-b border-gray-100 flex flex-col md:flex-row md:items-center md:justify-between gap-3 bg-gray-50/50">
                <div className="flex items-center gap-2">
                  <span className="text-base">📜</span>
                  <h2 className="text-sm font-bold text-gray-900">Change History</h2>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <input
                    type="text"
                    data-testid="audit-search-input"
                    value={auditSearchQuery}
                    onChange={(e) => setAuditSearchQuery(e.target.value)}
                    placeholder="Search change history..."
                    className="h-8 w-56 rounded-lg border border-gray-300 bg-white px-3 text-xs text-gray-800 placeholder:text-gray-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                  <select
                    data-testid="audit-entity-filter"
                    aria-label="Filter change history by category"
                    value={auditEntityFilter}
                    onChange={(e) => setAuditEntityFilter(e.target.value)}
                    className="h-8 rounded-lg border border-gray-300 bg-white px-2.5 text-xs font-medium text-gray-700 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                  >
                    <option value="">All Changes</option>
                    <option value="CAPABILITY">Capability (Framework &amp; Group)</option>
                    <option value="FRAMEWORK">Capability Framework</option>
                    <option value="GROUP">Capability Group</option>
                    <option value="SKILL">Skill</option>
                    <option value="PERIOD_LOCK">Assessment Period</option>
                  </select>
                  <span className="text-[11px] text-gray-500">Sorted newest first</span>
                </div>
              </div>

              <div className="p-5">
                {isLoadingAudit ? (
                  <div data-testid="audit-loading-state" className="space-y-3 py-4">
                    {[1, 2, 3].map((idx) => (
                      <div key={idx} className="h-14 rounded-lg bg-gray-100 animate-pulse" />
                    ))}
                  </div>
                ) : auditError ? (
                  <div
                    data-testid="audit-error-state"
                    className="p-6 text-center rounded-xl border border-red-200 bg-red-50/40 space-y-2"
                  >
                    <p className="text-xs font-bold text-red-800">{auditError}</p>
                    <button
                      type="button"
                      onClick={() => void loadAuditLogs()}
                      className="text-xs font-semibold text-red-700 underline cursor-pointer"
                    >
                      Retry
                    </button>
                  </div>
                ) : filteredAuditLogs.length === 0 ? (
                  <div
                    data-testid="audit-empty-state"
                    className="p-8 text-center rounded-xl border border-gray-200 bg-gray-50/40"
                  >
                    <p className="text-xs font-bold text-gray-700">No change history records found.</p>
                    <p className="text-[11px] text-gray-500 mt-1">
                      Changes to Capability Frameworks, Groups, Skills, and Period Locks will appear here.
                    </p>
                  </div>
                ) : (
                  <div data-testid="audit-log-list" className="space-y-4">
                    {filteredAuditLogs.map((log) => {
                      const summary = getAuditSummary(log);
                      const borderAccent = getAuditAccentStyle(log);
                      return (
                        <div
                          key={log.id}
                          data-testid={`audit-log-item-${log.id}`}
                          className={`border-l-4 ${borderAccent} pl-3.5 py-1 space-y-0.5`}
                        >
                          <div className="text-xs font-bold text-gray-900">{summary.title}</div>
                          <div className="text-xs text-gray-600">{summary.detail}</div>
                          <div className="text-[11px] text-gray-400">
                            {formatAuditTimestamp(log.changedAt)}  |  by {log.changedBy}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Confirmation Dialog for Disable / Enable */}
      {pendingStatusChange && (
        <div
          data-testid="status-confirm-modal"
          className="fixed inset-0 z-60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setPendingStatusChange(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-md bg-white rounded-xl border border-gray-200 shadow-xl p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-amber-50 text-amber-700 shrink-0">
                <AlertTriangle size={18} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-gray-900">
                  {pendingStatusChange.nextStatus === 'INACTIVE' ? 'Confirm Disable' : 'Confirm Enable'}
                </h3>
                <p className="text-xs text-gray-600 mt-1">
                  Are you sure you want to{' '}
                  {pendingStatusChange.nextStatus === 'INACTIVE' ? 'disable' : 're-enable'}{' '}
                  <strong>
                    {pendingStatusChange.name} ({pendingStatusChange.code})
                  </strong>
                  ?
                  {pendingStatusChange.nextStatus === 'INACTIVE' &&
                    ' Historical assessment records will be preserved.'}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                data-testid="cancel-status-change-btn"
                onClick={() => setPendingStatusChange(null)}
                className="px-3.5 py-1.5 rounded-lg border border-gray-300 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="confirm-status-change-btn"
                onClick={handleConfirmStatusChange}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer ${pendingStatusChange.nextStatus === 'INACTIVE'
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


      {/* RIGHT-SIDE DRAWER 1: Add / Edit Capability Framework (SD-09) */}

      <SideDrawer
        isOpen={isFrameworkDrawerOpen}
        onClose={handleCloseFrameworkDrawer}
        title={
          <span data-testid="framework-form-title">
            {editingFramework ? 'Edit Capability Framework' : 'Add Capability Framework'}
          </span>
        }
        width="w-full sm:w-11/12 max-w-xl"
        testId="framework-form-drawer"
      >
        <form
          onSubmit={handleFrameworkSubmit}
          noValidate
          className="flex flex-col h-full bg-white"
        >
          {/* Form Content */}
          <div className="flex-1 min-h-0 overflow-y-auto space-y-4">

            {/* Introduction */}
            <p className="text-xs text-gray-500 leading-relaxed">
              Configure framework code, version, description, and active status.
            </p>

            {/* General Error */}
            {fwGeneralError && (
              <div
                data-testid="framework-form-error"
                className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg flex items-start gap-2"
              >
                <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                <span>{fwGeneralError}</span>
              </div>
            )}

            {/* 1. Framework Code + Version */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-7">
                <label
                  htmlFor="fw-code-input"
                  className="block text-xs font-bold text-gray-700 mb-2"
                >
                  1. Framework Code *
                </label>
                <input
                  id="fw-code-input"
                  data-testid="fw-code-input"
                  type="text"
                  maxLength={50}
                  value={fwCode}
                  onChange={(e) => setFwCode(e.target.value.toUpperCase())}
                  placeholder="FW-..."
                  className={`w-full px-3.5 py-2.5 text-sm rounded-lg border ${fwFieldErrors.code
                    ? 'border-red-400 bg-red-50'
                    : 'border-gray-200 bg-white'
                    } focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors`}
                />
                {fwFieldErrors.code && (
                  <p
                    data-testid="fw-code-error"
                    className="text-[11px] text-red-600 mt-1"
                  >
                    {fwFieldErrors.code}
                  </p>
                )}
              </div>

              <div className="sm:col-span-5">
                <label
                  htmlFor="fw-version-input"
                  className="block text-xs font-bold text-gray-700 mb-2"
                >
                  2. Version
                </label>
                <input
                  id="fw-version-input"
                  data-testid="fw-version-input"
                  type="text"
                  maxLength={30}
                  value={fwVersion}
                  onChange={(e) => setFwVersion(e.target.value)}
                  placeholder="1.0"
                  className={`w-full px-3.5 py-2.5 text-sm rounded-lg border ${fwFieldErrors.version
                    ? 'border-red-400 bg-red-50'
                    : 'border-gray-200 bg-white'
                    } focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors`}
                />
                {fwFieldErrors.version && (
                  <p className="text-[11px] text-red-600 mt-1">
                    {fwFieldErrors.version}
                  </p>
                )}
              </div>
            </div>

            {/* 3. Framework Name */}
            <div>
              <label
                htmlFor="fw-name-input"
                className="block text-xs font-bold text-gray-700 mb-2"
              >
                3. Framework Name *
              </label>
              <input
                id="fw-name-input"
                data-testid="fw-name-input"
                type="text"
                maxLength={150}
                value={fwName}
                onChange={(e) => setFwName(e.target.value)}
                placeholder="Enter framework name"
                className={`w-full px-3.5 py-2.5 text-sm rounded-lg border ${fwFieldErrors.name
                  ? 'border-red-400 bg-red-50'
                  : 'border-gray-200 bg-white'
                  } focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors`}
              />
              {fwFieldErrors.name && (
                <p
                  data-testid="fw-name-error"
                  className="text-[11px] text-red-600 mt-1"
                >
                  {fwFieldErrors.name}
                </p>
              )}
            </div>

            {/* 4. Framework Description */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <label
                  htmlFor="fw-description-input"
                  className="text-xs font-bold text-gray-700"
                >
                  4. Framework Description
                </label>
                <span className="text-[11px] font-semibold text-gray-400 whitespace-nowrap">
                  {fwDescription.length} / 500 chars
                </span>
              </div>

              <textarea
                id="fw-description-input"
                data-testid="fw-description-input"
                rows={3}
                maxLength={500}
                value={fwDescription}
                onChange={(e) => setFwDescription(e.target.value.slice(0, 500))}
                placeholder="Describe the objectives, scope, or intended use of this framework..."
                className="w-full px-3.5 py-3 text-sm rounded-lg border border-gray-200 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors resize-y"
              />
              {fwFieldErrors.description && (
                <p className="text-[11px] text-red-600 mt-1">
                  {fwFieldErrors.description}
                </p>
              )}
            </div>

            {/* 5. Framework Status */}
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-2">
                5. Framework Status
              </label>

              <div
                data-testid="fw-status-card"
                onClick={() =>
                  setFwStatus((prev) =>
                    prev === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'
                  )
                }
                className={`p-3.5 rounded-xl border cursor-pointer transition-colors ${fwStatus === 'ACTIVE'
                  ? 'bg-emerald-50/50 border-emerald-200'
                  : 'bg-gray-50 border-gray-200'
                  }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-2.5 h-2.5 rounded-full ${fwStatus === 'ACTIVE'
                          ? 'bg-emerald-500'
                          : 'bg-gray-400'
                          }`}
                      />
                      <span
                        className={`text-sm font-bold ${fwStatus === 'ACTIVE'
                          ? 'text-emerald-800'
                          : 'text-gray-600'
                          }`}
                      >
                        {fwStatus === 'ACTIVE' ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-label="Framework status"
                    aria-checked={fwStatus === 'ACTIVE'}
                    data-testid="fw-status-toggle"
                    onClick={(e) => {
                      e.stopPropagation();
                      setFwStatus((prev) =>
                        prev === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'
                      );
                    }}
                    className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors ${fwStatus === 'ACTIVE'
                      ? 'bg-emerald-500'
                      : 'bg-gray-300'
                      }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${fwStatus === 'ACTIVE'
                        ? 'translate-x-5'
                        : 'translate-x-0'
                        }`}
                    />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Fixed Footer */}
          <div className="shrink-0 pt-5 mt-6 border-t border-gray-100 bg-white flex items-center justify-end gap-3">
            <button
              type="button"
              data-testid="fw-form-cancel-btn"
              onClick={handleCloseFrameworkDrawer}
              className="px-5 py-2.5 rounded-lg border border-gray-200 bg-white text-sm font-semibold text-gray-700 hover:bg-gray-50 transition-colors"
            >
              Cancel
            </button>

            <button
              type="submit"
              data-testid="fw-form-submit-btn"
              disabled={isFwSubmitting}
              className="px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold flex items-center gap-2 transition-colors"
            >
              {isFwSubmitting ? (
                <span>Saving...</span>
              ) : (
                <>
                  <Check size={16} />
                  <span>
                    {editingFramework ? 'Save Changes' : 'Save Framework'}
                  </span>
                </>
              )}
            </button>
          </div>
        </form>
      </SideDrawer>

      {/* RIGHT-SIDE DRAWER 2: Add / Edit Capability Group (SD-10) */}
      <SideDrawer
        isOpen={isGroupDrawerOpen}
        onClose={handleCloseGroupDrawer}
        title={
          <span data-testid="group-form-title">
            {editingGroup ? 'Edit Capability Group' : 'Add Capability Group'}
          </span>
        }
        width="w-full sm:w-11/12 max-w-xl"
        testId="group-form-drawer"
      >
        <form onSubmit={handleGroupFormSubmit} noValidate className="flex flex-col h-full">
          <div className="space-y-4 flex-1">
            <p className="text-xs text-gray-500">
              Configure capability group, expected target level, display order, and active status.
            </p>

            {formGeneralError && (
              <div
                data-testid="group-form-error"
                className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl flex items-start gap-2"
              >
                <AlertTriangle size={16} className="shrink-0 mt-0.5 text-red-600" />
                <span>{formGeneralError}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1.5">
                1. Applicable Capability Framework *
              </label>
              <div
                data-testid="group-framework-display"
                className="w-full px-3.5 py-2.5 bg-gray-50/80 border border-gray-200 rounded-xl text-xs sm:text-sm text-gray-600 font-medium flex items-center justify-between select-none cursor-not-allowed"
              >
                <span>{activeFramework.name}</span>
                <span className="border border-emerald-300 bg-emerald-50 text-emerald-700 text-[11px] font-bold px-2.5 py-0.5 rounded-full tracking-wider">
                  {activeFramework.status}
                </span>
              </div>
            </div>

            <div>
              <label htmlFor="group-name-input" className="block text-xs font-bold text-gray-700 mb-1.5">
                2. Capability Group Name *
              </label>
              <input
                id="group-name-input"
                data-testid="group-name-input"
                type="text"
                maxLength={150}
                value={formName}
                onChange={(e) => handleGroupNameChange(e.target.value)}
                className={`w-full px-3.5 py-2 text-xs sm:text-sm rounded-xl border ${formFieldErrors.name ? 'border-red-500 bg-red-50/20' : 'border-gray-200'
                  } focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600`}
              />
              {formFieldErrors.name && (
                <p data-testid="group-name-error" className="text-[11px] text-red-600 mt-1 font-medium">
                  {formFieldErrors.name}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
              <div className="sm:col-span-2">
                <label htmlFor="group-code-input" className="block text-xs font-bold text-gray-700 mb-1.5">
                  3. Capability Group Code *
                </label>
                <input
                  id="group-code-input"
                  data-testid="group-code-input"
                  type="text"
                  maxLength={50}
                  value={formCode}
                  readOnly
                  disabled
                  placeholder="Auto-generated..."
                  className={`w-full px-3.5 py-2 text-xs sm:text-sm font-mono rounded-xl border bg-gray-100 text-gray-600 placeholder:text-gray-400 cursor-not-allowed select-none ${formFieldErrors.code ? 'border-red-500' : 'border-gray-200'
                    }`}
                />
                {formFieldErrors.code && (
                  <p data-testid="group-code-error" className="text-[11px] text-red-600 mt-1 font-medium">
                    {formFieldErrors.code}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="group-display-order-input"
                  className="block text-xs font-bold text-gray-700 mb-1.5"
                >
                  4. Display Order *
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
                    } focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600`}
                />
                {formFieldErrors.displayOrder && (
                  <p
                    data-testid="group-display-order-error"
                    className="text-[11px] text-red-600 mt-1 font-medium"
                  >
                    {formFieldErrors.displayOrder}
                  </p>
                )}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="group-description-input" className="block text-xs font-bold text-gray-700">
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
                onChange={(e) => setFormDescription(e.target.value.slice(0, 500))}
                className={`w-full px-3.5 py-2 text-xs sm:text-sm rounded-xl border ${formFieldErrors.description ? 'border-red-500 bg-red-50/20' : 'border-gray-200'
                  } focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600`}
              />
              {formFieldErrors.description && (
                <p data-testid="group-description-error" className="text-[11px] text-red-600 mt-1 font-medium">
                  {formFieldErrors.description}
                </p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="block text-xs font-bold text-gray-700">
                  6. Expected Group Target Level (Scale 0 – 5)
                </label>
              </div>

              <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                {TARGET_LEVEL_OPTIONS.map((opt) => {
                  const isSelected = formTargetLevel === opt.value;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      data-testid={`target-level-btn-${opt.testId}`}
                      onClick={() => setFormTargetLevel(opt.value)}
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

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1.5">7. Status</label>
              <div
                data-testid="group-status-card"
                onClick={() => setFormStatus((prev) => (prev === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'))}
                className={`p-3.5 rounded-xl border flex items-center justify-between cursor-pointer transition-colors ${formStatus === 'ACTIVE'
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
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${formStatus === 'ACTIVE' ? 'bg-emerald-500' : 'bg-gray-300'
                    }`}
                >
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${formStatus === 'ACTIVE' ? 'translate-x-5' : 'translate-x-0'
                      }`}
                  />
                </button>
              </div>
            </div>
          </div>

          <div className="pt-5 mt-6 border-t border-gray-100 flex items-center justify-end gap-3">
            <button
              type="button"
              data-testid="group-form-cancel-btn"
              onClick={handleCloseGroupDrawer}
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
      </SideDrawer>

      {/* RIGHT-SIDE DRAWER 3: Add / Edit Skill (SD-11) */}
      <SideDrawer
        isOpen={isSkillDrawerOpen}
        onClose={handleCloseSkillDrawer}
        title={
          <span data-testid="skill-form-title">
            {editingSkill ? 'Edit Skill' : 'Add New Skill'}
          </span>
        }
        width="w-full sm:w-11/12 max-w-xl"
        testId="skill-form-drawer"
      >
        <form onSubmit={handleSkillFormSubmit} noValidate className="flex flex-col h-full">
          <div className="space-y-4 flex-1">
            <p className="text-xs text-gray-500">
              Assign Skill to a Capability Group and ensure Skill Code uniqueness across the entire Framework.
            </p>

            {skillGeneralError && (
              <div
                data-testid="skill-form-error"
                className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl flex items-start gap-2"
              >
                <AlertTriangle size={16} className="shrink-0 mt-0.5 text-red-600" />
                <span>{skillGeneralError}</span>
              </div>
            )}

            {editingSkill && (
              <div
                data-testid="skill-history-note"
                className="p-3 bg-amber-50 border border-amber-200 text-amber-800 text-xs rounded-xl flex items-start gap-2"
              >
                <AlertTriangle size={16} className="shrink-0 mt-0.5 text-amber-600" />
                <span>Skills with historical assessments should be set to INACTIVE instead of deleted.</span>
              </div>
            )}

            <div>
              <label htmlFor="skill-group-select" className="block text-xs font-bold text-gray-700 mb-1.5">
                1. Parent Capability Group *
              </label>
              <select
                id="skill-group-select"
                data-testid="skill-group-select"
                disabled={!!editingSkill}
                value={formSkillGroupId}
                onChange={(e) => handleSkillGroupChange(e.target.value)}
                className={`w-full px-3.5 py-2 text-xs sm:text-sm rounded-xl border ${skillFieldErrors.groupId ? 'border-red-500 bg-red-50/20' : 'border-gray-200'
                  } ${editingSkill
                    ? 'bg-gray-100 text-gray-600 cursor-not-allowed'
                    : 'bg-white text-gray-900 cursor-pointer'
                  } focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600`}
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

            <div>
              <label htmlFor="skill-name-input" className="block text-xs font-bold text-gray-700 mb-1.5">
                2. Technical Skill Name *
              </label>
              <input
                id="skill-name-input"
                data-testid="skill-name-input"
                type="text"
                maxLength={150}
                value={formSkillName}
                onChange={(e) => handleSkillNameChange(e.target.value)}
                className={`w-full px-3.5 py-2 text-xs sm:text-sm rounded-xl border ${skillFieldErrors.name ? 'border-red-500 bg-red-50/20' : 'border-gray-200'
                  } focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600`}
              />
              {skillFieldErrors.name && (
                <p data-testid="skill-name-error" className="text-[11px] text-red-600 mt-1 font-medium">
                  {skillFieldErrors.name}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
              <div className="sm:col-span-2">
                <label htmlFor="skill-code-input" className="block text-xs font-bold text-gray-700 mb-1.5">
                  3. Skill Code *
                </label>
                <input
                  id="skill-code-input"
                  data-testid="skill-code-input"
                  type="text"
                  maxLength={50}
                  value={formSkillCode}
                  readOnly
                  disabled
                  placeholder="Auto-generated..."
                  className={`w-full px-3.5 py-2 text-xs sm:text-sm font-mono rounded-xl border bg-gray-100 text-gray-600 placeholder:text-gray-400 cursor-not-allowed select-none ${skillFieldErrors.code ? 'border-red-500' : 'border-gray-200'
                    }`}
                />
                {skillFieldErrors.code && (
                  <p data-testid="skill-code-error" className="text-[11px] text-red-600 mt-1 font-medium">
                    {skillFieldErrors.code}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="skill-display-order-input"
                  className="block text-xs font-bold text-gray-700 mb-1.5"
                >
                  4. Column Order *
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
                    } focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600`}
                />
                {skillFieldErrors.displayOrder && (
                  <p
                    data-testid="skill-display-order-error"
                    className="text-[11px] text-red-600 mt-1 font-medium"
                  >
                    {skillFieldErrors.displayOrder}
                  </p>
                )}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="skill-description-input" className="block text-xs font-bold text-gray-700">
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
                rows={4}
                maxLength={500}
                value={formSkillDescription}
                onChange={(e) => setFormSkillDescription(e.target.value.slice(0, 500))}
                className={`w-full px-3.5 py-2 text-xs sm:text-sm rounded-xl border ${skillFieldErrors.description ? 'border-red-500 bg-red-50/20' : 'border-gray-200'
                  } focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600`}
              />
              {skillFieldErrors.description && (
                <p data-testid="skill-description-error" className="text-[11px] text-red-600 mt-1 font-medium">
                  {skillFieldErrors.description}
                </p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="block text-xs font-bold text-gray-700">
                  6. Skill-Specific Target Level (Optional, 0  -  5)
                </label>
              </div>

              <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                {SKILL_TARGET_LEVEL_OPTIONS.map((opt) => {
                  const isSelected = formSkillTargetLevel === opt.value;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      data-testid={`skill-target-level-btn-${opt.testId}`}
                      onClick={() => setFormSkillTargetLevel(opt.value)}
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

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1.5">
                7. Skill Status &amp; History Preservation Rule
              </label>
              <div
                data-testid="skill-status-card"
                onClick={() =>
                  setFormSkillStatus((prev) => (prev === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'))
                }
                className={`p-3.5 rounded-xl border flex items-center justify-between cursor-pointer transition-colors ${formSkillStatus === 'ACTIVE'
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
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${formSkillStatus === 'ACTIVE' ? 'bg-emerald-500' : 'bg-gray-300'
                    }`}
                >
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${formSkillStatus === 'ACTIVE' ? 'translate-x-5' : 'translate-x-0'
                      }`}
                  />
                </button>
              </div>
            </div>
          </div>

          <div className="pt-5 mt-6 border-t border-gray-100 flex items-center justify-end gap-3">
            <button
              type="button"
              data-testid="skill-form-cancel-btn"
              onClick={handleCloseSkillDrawer}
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
      </SideDrawer>
    </div>
  );
}
