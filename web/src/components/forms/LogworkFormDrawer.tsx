import { useState, useEffect } from 'react';
import api from '../../lib/api';
import SideDrawer from '../common/SideDrawer';
import { toast } from 'react-hot-toast';
import Button from '../common/Button';
import Combobox from '../common/Combobox';
import type { Logwork, Employee, Project } from '../../types/api';

interface LogworkFormDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  initialData: Logwork | null;
  onSuccess: () => void;
}

interface LogworkFormState {
  employeeId: string;
  projectId: string;
  date: string;
  effort: string;
  seniority: string;
  note: string;
}

const DEFAULT_FORM = (): LogworkFormState => ({
  employeeId: '',
  projectId: '',
  date: new Date().toISOString().split('T')[0],
  effort: '',
  seniority: '',
  note: '',
});

export default function LogworkFormDrawer({ isOpen, onClose, initialData, onSuccess }: LogworkFormDrawerProps) {
  const isEditing = !!initialData?.id;
  const [formData, setFormData] = useState<LogworkFormState>(DEFAULT_FORM());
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
      setFormData({
        employeeId: initialData.employeeId || '',
        projectId: initialData.projectId || '',
        date: initialData.date ? new Date(initialData.date).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
        effort: initialData.effort != null ? String(initialData.effort) : '',
        seniority: initialData.seniority != null ? String(initialData.seniority) : '',
        note: initialData.note || '',
      });
    } else if (isOpen) {
      setFormData(DEFAULT_FORM());
    }
  }, [isOpen, initialData]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>): void => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    if (!formData.employeeId || !formData.projectId || !formData.date || formData.effort === '') {
      toast.error('Employee, Project, Date, and Effort are required.');
      return;
    }

    const effort = parseFloat(formData.effort);
    if (isNaN(effort) || effort < 0 || effort > 2) {
      toast.error('Effort must be between 0 and 2 days.');
      return;
    }

    try {
      setLoading(true);
      const payload = {
        employeeId: formData.employeeId,
        projectId: formData.projectId,
        date: new Date(formData.date).toISOString(),
        effort,
        seniority: formData.seniority !== '' ? parseFloat(formData.seniority) : undefined,
        note: formData.note || undefined,
      };

      if (isEditing) {
        await api.patch(`/api/logwork/${initialData!.id}`, payload);
        toast.success('Logwork entry updated successfully');
      } else {
        await api.post('/api/logwork', payload);
        toast.success('Logwork entry created successfully');
      }
      onSuccess();
      onClose();
    } catch (err: unknown) {
      const e = err as { response?: { data?: { error?: { message?: string } } } };
      toast.error(e?.response?.data?.error?.message || 'Failed to save logwork entry');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SideDrawer isOpen={isOpen} onClose={onClose} title={isEditing ? 'Edit Logwork Entry' : 'Create Logwork Entry'} width="w-full sm:w-[480px]">
      <form onSubmit={handleSubmit} className="space-y-4 flex flex-col h-full">
        <div className="flex-1 space-y-4">
          <div className="z-20 relative">
            <label className="block text-sm font-medium text-gray-700 mb-1">Employee *</label>
            <Combobox
              options={employees.map(emp => ({ value: emp.id, label: emp.fullName, subtitle: `${emp.id} • ${emp.seniority ? Number(emp.seniority).toFixed(1) : '1.0'} • ${emp.squad?.name || 'No Squad'} • ${emp.email}` }))}
              searchKeys={['label', 'subtitle', 'value']}
              value={formData.employeeId}
              onChange={(val) => {
                const v = String(val ?? '');
                const emp = employees.find(e => e.id === v);
                setFormData(prev => ({
                  ...prev,
                  employeeId: v,
                  seniority: emp?.seniority != null ? String(emp.seniority) : prev.seniority,
                }));
              }}
              placeholder="Search employees..."
            />
          </div>

          <div className="z-10 relative">
            <label className="block text-sm font-medium text-gray-700 mb-1">Project *</label>
            <Combobox
              options={projects.map(p => ({ value: p.id, label: p.name, subtitle: `${p.id} • ${p.squad?.name || 'No Squad'} • ${p.status || 'Active'}` }))}
              searchKeys={['label', 'subtitle', 'value']}
              value={formData.projectId}
              onChange={(val) => setFormData(prev => ({ ...prev, projectId: String(val ?? '') }))}
              placeholder="Search projects..."
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Date *</label>
            <input type="date" name="date" value={formData.date} onChange={handleChange} className="frappe-input w-full p-2" required />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Effort (days) * <span className="text-gray-400 font-normal">0–2</span></label>
              <input type="number" name="effort" value={formData.effort} onChange={handleChange} className="frappe-input w-full p-2" min="0" max="2" step="0.25" required placeholder="e.g. 1.0" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Seniority <span className="text-gray-400 font-normal">(auto-filled)</span></label>
              <input type="number" name="seniority" value={formData.seniority} onChange={handleChange} className="frappe-input w-full p-2 bg-gray-50" min="0" step="0.1" placeholder="e.g. 1.5" />
            </div>
          </div>

          {formData.effort !== '' && formData.seniority !== '' && (
            <p className="text-xs text-gray-500">
              SR MD = {(parseFloat(formData.effort) * parseFloat(formData.seniority)).toFixed(3)}
            </p>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Note</label>
            <textarea name="note" value={formData.note} onChange={handleChange} className="frappe-input w-full p-2 h-20" placeholder="Optional note..." />
          </div>
        </div>

        <div className="pt-4 mt-6 border-t border-gray-100 flex justify-end gap-3 sticky bottom-0 bg-white shadow-[0_-10px_10px_-10px_rgba(0,0,0,0.05)] py-2">
          <Button type="button" onClick={onClose} variant="secondary" disabled={loading}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={loading}>{loading ? 'Saving...' : isEditing ? 'Update Entry' : 'Log Work'}</Button>
        </div>
      </form>
    </SideDrawer>
  );
}
