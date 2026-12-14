import { useState, useEffect } from 'react';
import api from '../../lib/api';
import SideDrawer from '../common/SideDrawer';
import { toast } from 'react-hot-toast';
import Button from '../common/Button';
import Combobox from '../common/Combobox';
import type { Project, Employee } from '../../types/api';

const STATUS_OPTIONS = ['NEW', 'QUALIFY', 'PLANNING', 'DELIVERING', 'LIQUIDATION', 'CLOSED', 'CANCELLED'];
const REPORT_TYPE_OPTIONS = ['Weekly', 'Bi-weekly', 'Monthly', 'None'];
const PROJECT_WRITEBACK_MODES = { DB_ONLY: 'db_only', DB_AND_SHEETS: 'db_and_sheets' } as const;

interface ClientOption { id: string; name: string; }
interface SquadOption { id: string; name: string; }

interface ProjectEditDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  project: Project | null;
  onSuccess: () => void;
}

interface FormState {
  name: string;
  status: string;
  type: string;
  subType: string;
  reportType: string;
  clientId: string | null;
  squadId: string | null;
  pmId: string | null;
  amId: string | null;
  dmId: string | null;
  startDate: string;
  endDate: string;
}

const DEFAULT_FORM: FormState = {
  name: '', status: 'NEW', type: '', subType: '', reportType: '',
  clientId: null, squadId: null, pmId: null, amId: null, dmId: null,
  startDate: '', endDate: '',
};

const normalizeOptional = (value: string | null | undefined): string | null => {
  if (value === undefined || value === null) return null;
  if (typeof value === 'string' && value.trim() === '') return null;
  return value;
};

export default function ProjectEditDrawer({ isOpen, onClose, project, onSuccess }: ProjectEditDrawerProps) {
  const isCreating = !project?.id;
  const [formData, setFormData] = useState<FormState>(DEFAULT_FORM);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [squads, setSquads] = useState<SquadOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [writebackMode, setWritebackMode] = useState<string>(PROJECT_WRITEBACK_MODES.DB_ONLY);

  useEffect(() => {
    if (!isOpen) return;
    Promise.all([
      api.get('/api/employees'),
      api.get('/api/clients'),
      api.get('/api/squads'),
      api.get('/api/settings/project-writeback-mode'),
    ]).then(([empRes, clientRes, squadRes, settingsRes]) => {
      setEmployees(empRes.data);
      setClients(clientRes.data);
      setSquads(squadRes.data);
      setWritebackMode(settingsRes.data?.mode || PROJECT_WRITEBACK_MODES.DB_ONLY);
    }).catch(() => toast.error('Failed to load form data.'));
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && project) {
      setFormData({
        name: project.name || '',
        status: project.status || '',
        type: project.type || '',
        subType: project.subType || '',
        reportType: project.reportType || '',
        clientId: project.clientId || null,
        squadId: project.squadId || null,
        pmId: project.pmId || null,
        amId: project.amId || null,
        dmId: project.dmId || null,
        startDate: project.startDate ? new Date(project.startDate).toISOString().split('T')[0] : '',
        endDate: project.endDate ? new Date(project.endDate).toISOString().split('T')[0] : '',
      });
    } else if (isOpen && !project) {
      setFormData(DEFAULT_FORM);
    }
  }, [isOpen, project]);

  const set = (field: keyof FormState) => (val: string | number | null): void =>
    setFormData(prev => ({ ...prev, [field]: val as string | null }));

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>): void =>
    setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }));

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    const name = formData.name?.trim();
    if (!name) { toast.error('Project name is required.'); return; }

    try {
      setLoading(true);
      const payload = {
        name,
        status:     normalizeOptional(formData.status),
        type:       normalizeOptional(formData.type),
        subType:    normalizeOptional(formData.subType),
        reportType: normalizeOptional(formData.reportType),
        clientId:   normalizeOptional(formData.clientId),
        squadId:    normalizeOptional(formData.squadId),
        pmId:       normalizeOptional(formData.pmId),
        amId:       normalizeOptional(formData.amId),
        dmId:       normalizeOptional(formData.dmId),
        startDate:  normalizeOptional(formData.startDate),
        endDate:    normalizeOptional(formData.endDate),
      };

      if (isCreating) {
        const id = `PRJ-${crypto.randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()}`;
        await api.post('/api/projects', { id, ...payload }, { skipErrorToast: true } as never);
        toast.success('Project created successfully.');
      } else {
        const response = await api.patch(`/api/projects/${project!.id}`, payload, { skipErrorToast: true } as never);
        const sync = response.data?.sync;
        if (sync?.status === 'partial') {
          toast.success('Project saved. Google Sheets sync incomplete.');
        } else if (sync?.mode === PROJECT_WRITEBACK_MODES.DB_AND_SHEETS && sync?.status === 'full') {
          toast.success('Project updated and synced to Google Sheets.');
        } else {
          toast.success('Project saved successfully.');
        }
      }
      onSuccess();
      onClose();
    } catch (err: unknown) {
      const e = err as { response?: { data?: { error?: string; details?: string } } };
      const msg = e?.response?.data?.error || e?.response?.data?.details || 'Failed to save project.';
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const empOptions = employees.map(e => ({
    value: e.id,
    label: e.fullName,
    subtitle: `${e.id} · ${e.jobTitle || '—'} · ${e.squad?.name || 'No Squad'}`,
  }));

  return (
    <SideDrawer isOpen={isOpen} onClose={onClose} title={isCreating ? 'Create Project' : `Edit Project: ${project?.id}`} width="w-full sm:w-[560px]">
      <form onSubmit={handleSubmit} className="flex h-full flex-col space-y-4">
        <div className="flex-1 space-y-4 overflow-y-auto pr-1">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Project Name *</label>
            <input name="name" value={formData.name || ''} onChange={handleChange} className="frappe-input w-full p-2" required />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Status</label>
              <select name="status" value={formData.status || ''} onChange={handleChange} className="frappe-input w-full p-2">
                <option value="">— No Status —</option>
                {STATUS_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Report Type</label>
              <select name="reportType" value={formData.reportType || ''} onChange={handleChange} className="frappe-input w-full p-2">
                <option value="">— None —</option>
                {REPORT_TYPE_OPTIONS.map(rt => <option key={rt} value={rt}>{rt}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Type</label>
              <input name="type" value={formData.type || ''} onChange={handleChange} className="frappe-input w-full p-2" placeholder="e.g. T&M, Fixed Price" />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Sub Type</label>
              <input name="subType" value={formData.subType || ''} onChange={handleChange} className="frappe-input w-full p-2" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Start Date</label>
              <input type="date" name="startDate" value={formData.startDate || ''} onChange={handleChange} className="frappe-input w-full p-2" />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">End Date</label>
              <input type="date" name="endDate" value={formData.endDate || ''} onChange={handleChange} className="frappe-input w-full p-2" />
            </div>
          </div>

          <div className="relative z-30">
            <label className="mb-1 block text-sm font-medium text-gray-700">Client</label>
            <Combobox
              clearable
              options={clients.map(c => ({ value: c.id, label: c.name, subtitle: c.id }))}
              searchKeys={['label', 'value']}
              value={formData.clientId}
              onChange={set('clientId')}
              placeholder="Search clients..."
            />
          </div>

          <div className="relative z-20">
            <label className="mb-1 block text-sm font-medium text-gray-700">Squad</label>
            <Combobox
              clearable
              options={squads.map(s => ({ value: s.id, label: s.name, subtitle: s.id }))}
              searchKeys={['label', 'value']}
              value={formData.squadId}
              onChange={set('squadId')}
              placeholder="Search squads..."
            />
          </div>

          <div className="relative z-10">
            <label className="mb-1 block text-sm font-medium text-gray-700">Project Manager (PM)</label>
            <Combobox clearable options={empOptions} searchKeys={['label', 'subtitle', 'value']} value={formData.pmId} onChange={set('pmId')} placeholder="Search employees..." />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Account Manager (AM)</label>
            <Combobox clearable options={empOptions} searchKeys={['label', 'subtitle', 'value']} value={formData.amId} onChange={set('amId')} placeholder="Search employees..." />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Delivery Manager (DM)</label>
            <Combobox clearable options={empOptions} searchKeys={['label', 'subtitle', 'value']} value={formData.dmId} onChange={set('dmId')} placeholder="Search employees..." />
          </div>

          <p className="pt-1 text-xs italic text-gray-400">Computed columns (Sale MD, Alloc MD, Total Cost MD, Expense MD) are read-only and managed in Google Sheets.</p>
        </div>

        <div className="sticky bottom-0 mt-2 flex justify-end gap-3 border-t border-gray-100 bg-white py-2 pt-4 shadow-[0_-10px_10px_-10px_rgba(0,0,0,0.05)]">
          <Button type="button" onClick={onClose} variant="secondary" disabled={loading}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={loading}>
            {loading ? 'Saving...' : isCreating ? 'Create Project' : writebackMode === PROJECT_WRITEBACK_MODES.DB_AND_SHEETS ? 'Save & Sync to Sheets' : 'Save Project'}
          </Button>
        </div>
      </form>
    </SideDrawer>
  );
}
