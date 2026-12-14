import { useState, useEffect } from 'react';
import api from '../../lib/api';
import SideDrawer from '../common/SideDrawer';
import { toast } from 'react-hot-toast';
import Button from '../common/Button';
import Combobox from '../common/Combobox';
import type { RaidItem, Project, Employee } from '../../types/api';

interface RaidFormDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  initialData: Partial<RaidItem> | null;
  onSuccess: () => void;
}

interface RaidFormState {
  projectId: string;
  raidType: string;
  description: string;
  impact: string;
  likelihood: string;
  status: string;
  ownerId: string;
  targetEndDate: string;
  mitigation: string;
}

const DEFAULT_FORM: RaidFormState = {
  projectId: '',
  raidType: 'Risk',
  description: '',
  impact: 'Medium',
  likelihood: 'Medium',
  status: 'OPEN',
  ownerId: '',
  targetEndDate: '',
  mitigation: '',
};

export default function RaidFormDrawer({ isOpen, onClose, initialData, onSuccess }: RaidFormDrawerProps) {
  const isEditing = !!initialData?.id;
  const [formData, setFormData] = useState<RaidFormState>(DEFAULT_FORM);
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
        raidType: initialData.raidType ?? 'Risk',
        description: initialData.description ?? '',
        impact: initialData.impact ?? 'Medium',
        likelihood: initialData.likelihood ?? 'Medium',
        status: initialData.status ?? 'OPEN',
        ownerId: initialData.ownerId ?? '',
        targetEndDate: initialData.targetEndDate
          ? new Date(initialData.targetEndDate).toISOString().split('T')[0]
          : '',
        mitigation: initialData.mitigation ?? '',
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
    if (!formData.projectId || !formData.description) {
      toast.error('Project & Description are required.');
      return;
    }

    try {
      setLoading(true);
      const payload = {
        ...formData,
        targetEndDate: formData.targetEndDate ? new Date(formData.targetEndDate).toISOString() : null,
      };

      if (isEditing) {
        await api.patch(`/api/raid/${initialData!.id}`, payload);
        toast.success('RAID updated successfully');
      } else {
        await api.post('/api/raid', payload);
        toast.success('RAID created successfully');
      }
      onSuccess();
      onClose();
    } finally {
      setLoading(false);
    }
  };

  return (
    <SideDrawer
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? 'Edit RAID Item' : 'Create RAID Item'}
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

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Type *</label>
              <select name="raidType" value={formData.raidType} onChange={handleChange} className="frappe-input w-full p-2" required>
                <option value="Risk">Risk</option>
                <option value="Assumption">Assumption</option>
                <option value="Issue">Issue</option>
                <option value="Dependency">Dependency</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
              <select name="status" value={formData.status} onChange={handleChange} className="frappe-input w-full p-2">
                <option value="OPEN">Open</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="MITIGATED">Mitigated</option>
                <option value="ACCEPTED">Accepted</option>
                <option value="CLOSED">Closed</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Impact</label>
              <select name="impact" value={formData.impact} onChange={handleChange} className="frappe-input w-full p-2">
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Likelihood</label>
              <select name="likelihood" value={formData.likelihood} onChange={handleChange} className="frappe-input w-full p-2">
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
                <option value="N/A">N/A</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Description *</label>
            <textarea name="description" value={formData.description} onChange={handleChange} className="frappe-input w-full p-2 h-20" required />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Mitigation / Notes</label>
            <textarea name="mitigation" value={formData.mitigation} onChange={handleChange} className="frappe-input w-full p-2 h-20" />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="z-10 relative">
              <label className="block text-sm font-medium text-gray-700 mb-1">Owner</label>
              <Combobox
                options={employees.map(e => ({ value: e.id, label: e.fullName, subtitle: `${e.id} • ${e.seniority != null ? Number(e.seniority).toFixed(1) : '1.0'} • ${e.squad?.name ?? 'No Squad'} • ${e.email}` }))}
                searchKeys={['label', 'subtitle', 'value']}
                value={formData.ownerId}
                onChange={(val) => setFormData(prev => ({ ...prev, ownerId: String(val ?? '') }))}
                placeholder="Search employees..."
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Target End Date</label>
              <input type="date" name="targetEndDate" value={formData.targetEndDate} onChange={handleChange} className="frappe-input w-full p-2" />
            </div>
          </div>
        </div>

        <div className="pt-4 mt-6 border-t border-gray-100 flex justify-end gap-3 sticky bottom-0 bg-white shadow-[0_-10px_10px_-10px_rgba(0,0,0,0.05)] py-2">
          <Button type="button" onClick={onClose} variant="secondary" disabled={loading}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={loading}>{loading ? 'Saving...' : 'Save RAID'}</Button>
        </div>
      </form>
    </SideDrawer>
  );
}
