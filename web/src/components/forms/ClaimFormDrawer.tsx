import { useState, useEffect, useRef } from 'react';
import api from '../../lib/api';
import SideDrawer from '../common/SideDrawer';
import { toast } from 'react-hot-toast';
import Button from '../common/Button';
import Combobox from '../common/Combobox';
import type { Project, Employee } from '../../types/api';

interface ClaimFormDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

interface ClaimFormState {
  projectId: string;
  employeeId: string;
  assignedReviewerId: string;
  claimStart: string;
  claimEnd: string;
  planStart: string;
  planEnd: string;
  planWorkload: string;
  claimWorkload: string;
  note: string;
}

const DEFAULT_FORM: ClaimFormState = {
  projectId: '',
  employeeId: '',
  assignedReviewerId: '',
  claimStart: '',
  claimEnd: '',
  planStart: '',
  planEnd: '',
  planWorkload: '',
  claimWorkload: '',
  note: '',
};

export default function ClaimFormDrawer({ isOpen, onClose, onSuccess }: ClaimFormDrawerProps) {
  const [formData, setFormData] = useState<ClaimFormState>(DEFAULT_FORM);
  const [projects, setProjects] = useState<Project[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(false);
  const submitting = useRef(false);
  const reviewers = employees.filter(employee => ['Admin', 'PMO'].includes(employee.role ?? '') && (!employee.endDate || new Date(employee.endDate) > new Date()));

  useEffect(() => {
    if (isOpen) {
      Promise.all([
        api.get('/api/projects'),
        api.get('/api/employees'),
      ]).then(([projRes, empRes]) => {
        setProjects(projRes.data);
        setEmployees(empRes.data);
      }).catch(() => toast.error('Failed to load form data'));

      setFormData(DEFAULT_FORM);
    }
  }, [isOpen]);

  const handleChange = (e: React.ChangeEvent<HTMLSelectElement | HTMLTextAreaElement | HTMLInputElement>): void => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    if (submitting.current) return;
    if (!formData.employeeId || !formData.assignedReviewerId) {
      toast.error('Employee and reviewer are required.');
      return;
    }

    try {
      submitting.current = true;
      setLoading(true);
      const payload = {
        projectId: formData.projectId || null,
        employeeId: formData.employeeId,
        assignedReviewerId: formData.assignedReviewerId,
        claimStart: formData.claimStart ? new Date(formData.claimStart).toISOString() : null,
        claimEnd: formData.claimEnd ? new Date(formData.claimEnd).toISOString() : null,
        planStart: formData.planStart ? new Date(formData.planStart).toISOString() : null,
        planEnd: formData.planEnd ? new Date(formData.planEnd).toISOString() : null,
        planWorkload: formData.planWorkload ? parseFloat(formData.planWorkload) : 0,
        claimWorkload: formData.claimWorkload ? parseFloat(formData.claimWorkload) : 0,
        note: formData.note,
      };

      await api.post('/api/allocations/claims', payload);
      toast.success('Claim submitted. Notifications have been queued.');
      onSuccess();
      onClose();
    } catch (err: unknown) {
      const e = err as { response?: { data?: { error?: { message?: string } } } };
      toast.error(e?.response?.data?.error?.message || 'Failed to submit claim');
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  };

  return (
    <SideDrawer
      isOpen={isOpen}
      onClose={onClose}
      title="Create Workload Claim"
      width="w-full sm:w-[500px]"
    >
      <form onSubmit={handleSubmit} className="space-y-4 flex flex-col h-full">
        <div className="flex-1 space-y-4">
          <div className="z-20 relative">
            <label className="block text-sm font-medium text-gray-700 mb-1">Project (optional for bench)</label>
            <Combobox
              options={projects.map(p => ({ value: p.id, label: p.name, subtitle: `${p.id} • ${p.squad?.name || 'No Squad'} • ${p.status || 'Active'}` }))}
              searchKeys={['label', 'subtitle', 'value']}
              value={formData.projectId}
              onChange={(val) => setFormData(prev => ({ ...prev, projectId: String(val ?? '') }))}
              placeholder="Search projects..."
            />
          </div>

          <div className="z-10 relative">
            <label className="block text-sm font-medium text-gray-700 mb-1">Employee *</label>
            <Combobox
              options={employees.map(e => ({ value: e.id, label: e.fullName, subtitle: `${e.id} • ${e.seniority != null ? Number(e.seniority).toFixed(1) : '1.0'} • ${e.squad?.name || 'No Squad'} • ${e.email}` }))}
              searchKeys={['label', 'subtitle', 'value']}
              value={formData.employeeId}
              onChange={(val) => setFormData(prev => ({ ...prev, employeeId: String(val ?? '') }))}
              placeholder="Search employees..."
            />
            {!formData.employeeId && <input type="hidden" required />}
          </div>

          <div className="relative z-10">
            <label className="block text-sm font-medium text-gray-700 mb-1">Reviewer *</label>
            <Combobox options={reviewers.map(employee => ({ value: employee.id, label: employee.fullName, subtitle: employee.role || '' }))}
              value={formData.assignedReviewerId}
              onChange={value => setFormData(previous => ({ ...previous, assignedReviewerId: String(value ?? '') }))}
              placeholder="Search reviewers..." />
          </div>

          <div className="grid grid-cols-2 gap-4 pt-4 border-t border-gray-100">
            <div>
              <label className="block text-sm font-medium text-gray-500 mb-1">Old Start Date</label>
              <input type="date" name="planStart" value={formData.planStart} onChange={handleChange} className="frappe-input w-full p-2 bg-gray-50" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-500 mb-1">Old End Date</label>
              <input type="date" name="planEnd" value={formData.planEnd} onChange={handleChange} className="frappe-input w-full p-2 bg-gray-50" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">New Start Date</label>
              <input type="date" name="claimStart" value={formData.claimStart} onChange={handleChange} className="frappe-input w-full p-2 border-indigo-200" required />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">New End Date</label>
              <input type="date" name="claimEnd" value={formData.claimEnd} onChange={handleChange} className="frappe-input w-full p-2 border-indigo-200" required />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 pt-4 border-t border-gray-100">
            <div>
              <label className="block text-sm font-medium text-gray-500 mb-1">Old Workload (%)</label>
              <input type="number" min="0" max="100" step="0.01" name="planWorkload" value={formData.planWorkload} onChange={handleChange} className="frappe-input w-full p-2 bg-gray-50" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">New Workload (%)</label>
              <input type="number" min="0" max="100" step="0.01" name="claimWorkload" value={formData.claimWorkload} onChange={handleChange} className="frappe-input w-full p-2 border-indigo-200" required />
            </div>
          </div>

          <div className="pt-4 border-t border-gray-100">
            <label className="block text-sm font-medium text-gray-700 mb-1">Reason / Note *</label>
            <textarea name="note" value={formData.note} onChange={handleChange} className="frappe-input w-full p-2 h-20" required placeholder="Reason for the workload change request..." />
          </div>
        </div>

        <div className="pt-4 mt-6 border-t border-gray-100 flex justify-end gap-3 sticky bottom-0 bg-white shadow-[0_-10px_10px_-10px_rgba(0,0,0,0.05)] py-2">
          <Button type="button" onClick={onClose} variant="secondary" disabled={loading}>Cancel</Button>
          <Button type="submit" variant="frappe" disabled={loading}>{loading ? 'Submitting...' : 'Submit Claim'}</Button>
        </div>
      </form>
    </SideDrawer>
  );
}
