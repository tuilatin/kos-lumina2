import { useState, useEffect } from 'react';
import api from '../../lib/api';
import SideDrawer from '../common/SideDrawer';
import { toast } from 'react-hot-toast';
import Button from '../common/Button';
import Combobox from '../common/Combobox';
import type { Action, Project, Employee } from '../../types/api';

interface ActionFormDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  initialData: Partial<Action> | null;
  onSuccess: () => void;
}

interface ActionFormState {
  projectId: string;
  title: string;
  description: string;
  actionType: string;
  priority: string;
  status: string;
  picId: string;
}

const DEFAULT_FORM: ActionFormState = {
  projectId: '',
  title: '',
  description: '',
  actionType: 'Task',
  priority: 'Medium',
  status: 'Open',
  picId: '',
};

export default function ActionFormDrawer({ isOpen, onClose, initialData, onSuccess }: ActionFormDrawerProps) {
  const isEditing = !!initialData?.id;
  const [formData, setFormData] = useState<ActionFormState>(DEFAULT_FORM);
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
        projectId: initialData.projectId ?? '',
        title: initialData.title ?? '',
        description: initialData.description ?? '',
        actionType: initialData.actionType ?? 'Task',
        priority: initialData.priority ?? 'Medium',
        status: initialData.status ?? 'Open',
        picId: initialData.picId ?? '',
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
    if (!formData.projectId || !formData.title) {
      toast.error('Project & Title are required.');
      return;
    }

    try {
      setLoading(true);
      if (isEditing) {
        await api.patch(`/api/actions/${initialData!.id}`, formData);
        toast.success('Action updated successfully');
      } else {
        await api.post('/api/actions', formData);
        toast.success('Action created successfully');
      }
      onSuccess();
      onClose();
    } catch (err: unknown) {
      const e = err as { response?: { data?: { error?: { message?: string } } } };
      toast.error(e?.response?.data?.error?.message || 'Failed to save action');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SideDrawer
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? 'Edit Action Item' : 'Create Action Item'}
      width="w-full sm:w-[500px]"
    >
      <form onSubmit={handleSubmit} className="space-y-4 flex flex-col h-full">
        <div className="flex-1 space-y-4">
          <div className="z-20 relative">
            <label className="block text-sm font-medium text-gray-700 mb-1">Project *</label>
            <Combobox
              options={projects.map(p => ({ value: p.id, label: p.name, subtitle: `${p.id} • ${p.squad?.name ?? 'No Squad'} • ${p.status ?? 'Active'}` }))}
              searchKeys={['label', 'subtitle', 'value']}
              value={formData.projectId}
              onChange={(val) => setFormData(prev => ({ ...prev, projectId: String(val ?? '') }))}
              placeholder="Search projects..."
            />
            {!formData.projectId && <input type="hidden" required />}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Title *</label>
            <input type="text" name="title" value={formData.title} onChange={handleChange} className="frappe-input w-full p-2" required placeholder="Short title for this action" />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Type</label>
              <select name="actionType" value={formData.actionType} onChange={handleChange} className="frappe-input w-full p-2">
                <option value="Task">Task</option>
                <option value="Follow-up">Follow-up</option>
                <option value="Review">Review</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
              <select name="status" value={formData.status} onChange={handleChange} className="frappe-input w-full p-2">
                <option value="Open">Open</option>
                <option value="In Progress">In Progress</option>
                <option value="Done">Done</option>
                <option value="Closed">Closed</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Priority</label>
              <select name="priority" value={formData.priority} onChange={handleChange} className="frappe-input w-full p-2">
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>
            <div className="z-10 relative">
              <label className="block text-sm font-medium text-gray-700 mb-1">PIC (Owner)</label>
              <Combobox
                options={employees.map(e => ({ value: e.id, label: e.fullName, subtitle: `${e.id} • ${e.seniority != null ? Number(e.seniority).toFixed(1) : '1.0'} • ${e.squad?.name ?? 'No Squad'} • ${e.email}` }))}
                searchKeys={['label', 'subtitle', 'value']}
                value={formData.picId}
                onChange={(val) => setFormData(prev => ({ ...prev, picId: String(val ?? '') }))}
                placeholder="Search employees..."
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
            <textarea name="description" value={formData.description} onChange={handleChange} className="frappe-input w-full p-2 h-24" />
          </div>
        </div>

        <div className="pt-4 mt-6 border-t border-gray-100 flex justify-end gap-3 sticky bottom-0 bg-white shadow-[0_-10px_10px_-10px_rgba(0,0,0,0.05)] py-2">
          <Button type="button" onClick={onClose} variant="secondary" disabled={loading}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={loading}>{loading ? 'Saving...' : 'Save Action'}</Button>
        </div>
      </form>
    </SideDrawer>
  );
}
