import { useState, useEffect } from 'react';
import api from '../../lib/api';
import SideDrawer from '../common/SideDrawer';
import { toast } from 'react-hot-toast';
import Button from '../common/Button';
import Combobox from '../common/Combobox';
import type { Allocation, Project, Employee } from '../../types/api';

interface AllocationFormDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  initialData: Allocation | null;
  onSuccess: () => void;
}

interface AllocationFormState {
  employeeId: string;
  projectId: string;
  startDate: string;
  endDate: string;
  role: string;
  workload: string;
  planMd: string;
  spentMd: string;
  bookingStatus: string;
  note: string;
}

const DEFAULT_FORM: AllocationFormState = {
  employeeId: '',
  projectId: '',
  startDate: '',
  endDate: '',
  role: '',
  workload: '',
  planMd: '',
  spentMd: '',
  bookingStatus: '',
  note: '',
};

const normalizeWorkload = (v: string | number | null | undefined): number => {
  const n = parseFloat(String(v ?? ''));
  if (isNaN(n)) return 0;
  return Math.abs(n) <= 1 ? n * 100 : n;
};

export default function AllocationFormDrawer({ isOpen, onClose, initialData, onSuccess }: AllocationFormDrawerProps) {
  const isEditing = !!initialData?.id;
  const [formData, setFormData] = useState<AllocationFormState>(DEFAULT_FORM);
  const [projects, setProjects] = useState<Project[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isOpen) {
      Promise.all([
        api.get('/api/projects'),
        api.get('/api/employees'),
      ]).then(([projRes, empRes]) => {
        setProjects(projRes.data);
        setEmployees(empRes.data);
      }).catch(() => toast.error('Failed to load form data'));
    }
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && initialData) {
      const fmt = (v: string | null | undefined): string => v ? new Date(v).toISOString().split('T')[0] : '';
      setFormData({
        employeeId: initialData.employeeId || '',
        projectId: initialData.projectId || '',
        startDate: fmt(initialData.startDate),
        endDate: fmt(initialData.endDate),
        role: initialData.role || '',
        workload: initialData.workload != null ? String(Math.round(normalizeWorkload(initialData.workload))) : '',
        planMd: initialData.planMd != null ? String(initialData.planMd) : '',
        spentMd: initialData.spentMd != null ? String(initialData.spentMd) : '',
        bookingStatus: initialData.bookingStatus || '',
        note: initialData.note || '',
      });
    } else if (isOpen) {
      setFormData(DEFAULT_FORM);
    }
  }, [isOpen, initialData]);

  const handleChange = (e: React.ChangeEvent<HTMLSelectElement | HTMLTextAreaElement | HTMLInputElement>): void => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    if (!formData.employeeId || !formData.projectId) {
      toast.error('Employee and Project are required.');
      return;
    }

    try {
      setLoading(true);
      const payload = {
        startDate: formData.startDate ? new Date(formData.startDate).toISOString() : null,
        endDate: formData.endDate ? new Date(formData.endDate).toISOString() : null,
        role: formData.role || null,
        workload: formData.workload !== '' ? parseFloat(formData.workload) : null,
        planMd: formData.planMd !== '' ? parseFloat(formData.planMd) : null,
        spentMd: formData.spentMd !== '' ? parseFloat(formData.spentMd) : null,
        bookingStatus: formData.bookingStatus || null,
        note: formData.note || null,
      };

      if (isEditing) {
        await api.patch(`/api/allocations/${initialData!.id}`, payload);
        toast.success('Allocation updated successfully');
      } else {
        await api.post('/api/allocations', { employeeId: formData.employeeId, projectId: formData.projectId, ...payload });
        toast.success('Allocation created successfully');
      }
      onSuccess();
      onClose();
    } catch (err: unknown) {
      const e = err as { response?: { data?: { error?: { message?: string } } } };
      toast.error(e?.response?.data?.error?.message || 'Failed to save allocation');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SideDrawer
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? `Edit Allocation: ${initialData?.id}` : 'Create Allocation'}
      width="w-full sm:w-[500px]"
    >
      <form onSubmit={handleSubmit} className="space-y-4 flex flex-col h-full">
        <div className="flex-1 space-y-4">
          <div className="z-20 relative">
            <label className="block text-sm font-medium text-gray-700 mb-1">Employee *</label>
            {isEditing ? (
              <input
                value={`${initialData!.employeeId} — ${initialData!.employee?.fullName || ''}`}
                disabled
                className="frappe-input w-full p-2 bg-gray-50 text-gray-500"
              />
            ) : (
              <Combobox
                options={employees.map(e => ({ value: e.id, label: e.fullName, subtitle: `${e.id} • ${e.squad?.name || 'No Squad'} • ${e.email}` }))}
                searchKeys={['label', 'subtitle', 'value']}
                value={formData.employeeId}
                onChange={(val) => setFormData(prev => ({ ...prev, employeeId: String(val ?? '') }))}
                placeholder="Search employees..."
              />
            )}
          </div>

          <div className="z-10 relative">
            <label className="block text-sm font-medium text-gray-700 mb-1">Project *</label>
            {isEditing ? (
              <input
                value={`${initialData!.projectId} — ${initialData!.project?.name || ''}`}
                disabled
                className="frappe-input w-full p-2 bg-gray-50 text-gray-500"
              />
            ) : (
              <Combobox
                options={projects.map(p => ({ value: p.id, label: p.name, subtitle: `${p.id} • ${p.squad?.name || 'No Squad'} • ${p.status || 'Active'}` }))}
                searchKeys={['label', 'subtitle', 'value']}
                value={formData.projectId}
                onChange={(val) => setFormData(prev => ({ ...prev, projectId: String(val ?? '') }))}
                placeholder="Search projects..."
              />
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Role</label>
              <input type="text" name="role" value={formData.role} onChange={handleChange} className="frappe-input w-full p-2" placeholder="e.g. Developer, QA" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Booking Status</label>
              <select name="bookingStatus" value={formData.bookingStatus} onChange={handleChange} className="frappe-input w-full p-2">
                <option value="">— None —</option>
                <option value="Confirmed">Confirmed</option>
                <option value="Tentative">Tentative</option>
                <option value="Pending">Pending</option>
                <option value="Released">Released</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Start Date</label>
              <input type="date" name="startDate" value={formData.startDate} onChange={handleChange} className="frappe-input w-full p-2" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">End Date</label>
              <input type="date" name="endDate" value={formData.endDate} onChange={handleChange} className="frappe-input w-full p-2" />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 border-t border-gray-100 pt-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Workload (%)</label>
              <input type="number" name="workload" value={formData.workload} onChange={handleChange} className="frappe-input w-full p-2" min="0" max="200" step="10" placeholder="100" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Plan MD</label>
              <input type="number" name="planMd" value={formData.planMd} onChange={handleChange} className="frappe-input w-full p-2" min="0" step="0.5" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Spent MD</label>
              <input type="number" name="spentMd" value={formData.spentMd} onChange={handleChange} className="frappe-input w-full p-2" min="0" step="0.5" />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Note</label>
            <textarea name="note" value={formData.note} onChange={handleChange} className="frappe-input w-full p-2 h-16" placeholder="Optional note..." />
          </div>
        </div>

        <div className="pt-4 mt-6 border-t border-gray-100 flex justify-end gap-3 sticky bottom-0 bg-white shadow-[0_-10px_10px_-10px_rgba(0,0,0,0.05)] py-2">
          <Button type="button" onClick={onClose} variant="secondary" disabled={loading}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={loading}>{loading ? 'Saving...' : isEditing ? 'Update Allocation' : 'Create Allocation'}</Button>
        </div>
      </form>
    </SideDrawer>
  );
}
