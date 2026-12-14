import { useState, useEffect, useRef } from 'react';
import api from '../../lib/api';
import SideDrawer from '../common/SideDrawer';
import { toast } from 'react-hot-toast';
import Button from '../common/Button';
import Combobox from '../common/Combobox';
import type { Project, Employee } from '../../types/api';

interface BudgetSubmitDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

interface BudgetFormState {
  projectId: string;
  requestToId: string;
  allocMd: string;
  note: string;
}

const DEFAULT_FORM: BudgetFormState = { projectId: '', requestToId: '', allocMd: '', note: '' };

export default function BudgetSubmitDrawer({ isOpen, onClose, onSuccess }: BudgetSubmitDrawerProps) {
  const [formData, setFormData] = useState<BudgetFormState>(DEFAULT_FORM);
  const [projects, setProjects] = useState<Project[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(false);
  const submitting = useRef(false);

  useEffect(() => {
    if (isOpen) {
      Promise.all([
        api.get('/api/projects'),
        api.get('/api/employees'),
      ]).then(([projRes, empRes]) => {
        setProjects(projRes.data);
        setEmployees((empRes.data as Employee[]).filter(employee =>
          ['Admin', 'PMO'].includes(employee.role || '') && (!employee.endDate || new Date(employee.endDate) > new Date())));
      }).catch(() => toast.error('Failed to load form data'));

      setFormData(DEFAULT_FORM);
    }
  }, [isOpen]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>): void => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    if (submitting.current) return;
    if (!formData.projectId || !formData.requestToId) {
      toast.error('Project and Approver are required.');
      return;
    }

    try {
      submitting.current = true;
      setLoading(true);
      await api.post('/api/budgets/submit', {
        projectId: formData.projectId,
        requestToId: formData.requestToId,
        allocMd: formData.allocMd !== '' ? parseFloat(formData.allocMd) : null,
        note: formData.note || null,
      });
      toast.success('Budget request submitted. Notifications have been queued.');
      onSuccess();
      onClose();
    } catch (err: unknown) {
      const e = err as { response?: { data?: { error?: { message?: string } } } };
      toast.error(e?.response?.data?.error?.message || 'Failed to submit budget request');
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  };

  return (
    <SideDrawer isOpen={isOpen} onClose={onClose} title="Submit Budget Request" width="w-full sm:w-[480px]">
      <form onSubmit={handleSubmit} className="space-y-4 flex flex-col h-full">
        <div className="flex-1 space-y-4">
          <div className="z-20 relative">
            <label className="block text-sm font-medium text-gray-700 mb-1">Project *</label>
            <Combobox
              options={projects.map(p => ({ value: p.id, label: p.name, subtitle: `${p.id} • ${p.squad?.name || 'No Squad'} • ${p.status || 'Active'}` }))}
              searchKeys={['label', 'subtitle', 'value']}
              value={formData.projectId}
              onChange={(val) => setFormData(prev => ({ ...prev, projectId: String(val ?? '') }))}
              placeholder="Search projects..."
            />
          </div>

          <div className="z-10 relative">
            <label className="block text-sm font-medium text-gray-700 mb-1">Approver (Request To) *</label>
            <Combobox
              options={employees.map(emp => ({ value: emp.id, label: emp.fullName, subtitle: `${emp.id} • ${emp.jobTitle || '—'} • ${emp.squad?.name || 'No Squad'}` }))}
              searchKeys={['label', 'subtitle', 'value']}
              value={formData.requestToId}
              onChange={(val) => setFormData(prev => ({ ...prev, requestToId: String(val ?? '') }))}
              placeholder="Search employees..."
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Requested MD Allocation</label>
            <input type="number" name="allocMd" value={formData.allocMd} onChange={handleChange} className="frappe-input w-full p-2" min="0" step="0.5" placeholder="e.g. 20" />
            <p className="text-xs text-gray-400 mt-1">Man-days of allocation requested for this project.</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Note / Justification</label>
            <textarea name="note" value={formData.note} onChange={handleChange} className="frappe-input w-full p-2 h-24" placeholder="Explain the need for this budget request..." />
          </div>

          <div className="bg-blue-50 border border-blue-100 rounded-md p-3 text-xs text-blue-700">
            The selected approver will receive an inbox notification and email. Push is sent to devices where notifications are enabled.
          </div>
        </div>

        <div className="pt-4 mt-6 border-t border-gray-100 flex justify-end gap-3 sticky bottom-0 bg-white shadow-[0_-10px_10px_-10px_rgba(0,0,0,0.05)] py-2">
          <Button type="button" onClick={onClose} variant="secondary" disabled={loading}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={loading}>{loading ? 'Submitting...' : 'Submit Request'}</Button>
        </div>
      </form>
    </SideDrawer>
  );
}
