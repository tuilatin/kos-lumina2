import { useState, useEffect } from 'react';
import api from '../../lib/api';
import SideDrawer from '../common/SideDrawer';
import { toast } from 'react-hot-toast';
import Button from '../common/Button';
import Combobox from '../common/Combobox';
import type { Milestone, Project } from '../../types/api';

interface MilestoneFormDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  initialData: Partial<Milestone> | null;
  onSuccess: () => void;
}

interface MilestoneFormState {
  projectId: string;
  deliverableName: string;
  acceptanceCriteria: string;
  startDate: string;
  endDate: string;
  deliveryStatus: string;
  invoiceDate: string;
  paymentMilestone: string;
  paymentStatus: string;
}

const DEFAULT_FORM: MilestoneFormState = {
  projectId: '',
  deliverableName: '',
  acceptanceCriteria: '',
  startDate: '',
  endDate: '',
  deliveryStatus: 'Not Started',
  invoiceDate: '',
  paymentMilestone: '',
  paymentStatus: '',
};

const formatYMD = (val: string | null | undefined): string =>
  val ? new Date(val).toISOString().split('T')[0] : '';

export default function MilestoneFormDrawer({ isOpen, onClose, initialData, onSuccess }: MilestoneFormDrawerProps) {
  const isEditing = !!initialData?.id;
  const [formData, setFormData] = useState<MilestoneFormState>(DEFAULT_FORM);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isOpen) {
      api.get('/api/projects')
        .then(res => setProjects(res.data))
        .catch(() => toast.error('Failed to load projects'));
    }
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && initialData) {
      setFormData({
        projectId: initialData.projectId || '',
        deliverableName: initialData.deliverableName || '',
        acceptanceCriteria: initialData.acceptanceCriteria || '',
        startDate: formatYMD(initialData.startDate),
        endDate: formatYMD(initialData.endDate),
        deliveryStatus: initialData.deliveryStatus || 'Not Started',
        invoiceDate: formatYMD(initialData.invoiceDate),
        paymentMilestone: initialData.paymentMilestone || '',
        paymentStatus: initialData.paymentStatus || '',
      });
    } else if (isOpen) {
      setFormData(DEFAULT_FORM);
    }
  }, [isOpen, initialData]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>): void => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    if (!formData.projectId || !formData.deliverableName) {
      toast.error('Project & Deliverable Name are required.');
      return;
    }

    try {
      setLoading(true);
      const payload: Record<string, string | null> = { ...formData };

      (['startDate', 'endDate', 'invoiceDate'] as const).forEach(key => {
        payload[key] = payload[key] ? new Date(payload[key] as string).toISOString() : null;
      });

      if (isEditing) {
        await api.patch(`/api/milestones/${initialData!.id}`, payload);
        toast.success('Milestone updated successfully');
      } else {
        await api.post('/api/milestones', payload);
        toast.success('Milestone created successfully');
      }
      onSuccess();
      onClose();
    } catch (err: unknown) {
      const e = err as { response?: { data?: { error?: { message?: string } } } };
      toast.error(e?.response?.data?.error?.message || 'Failed to save milestone');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SideDrawer isOpen={isOpen} onClose={onClose} title={isEditing ? 'Edit Milestone' : 'Create Milestone'} width="w-full sm:w-[500px]">
      <form onSubmit={handleSubmit} className="space-y-4 flex flex-col h-full">
        <div className="flex-1 space-y-4">
          <div className="z-10 relative">
            <label className="block text-sm font-medium text-gray-700 mb-1">Project *</label>
            <Combobox
              options={projects.map(p => ({ value: p.id, label: p.name, subtitle: `${p.id} • ${p.squad?.name || 'No Squad'} • ${p.status || 'Active'}` }))}
              searchKeys={['label', 'subtitle', 'value']}
              value={formData.projectId}
              onChange={(val) => setFormData(prev => ({ ...prev, projectId: String(val ?? '') }))}
              placeholder="Search projects..."
            />
            {!formData.projectId && <input type="hidden" required />}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Deliverable Name *</label>
            <input type="text" name="deliverableName" value={formData.deliverableName} onChange={handleChange} className="frappe-input w-full p-2" required />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Delivery Status</label>
            <select name="deliveryStatus" value={formData.deliveryStatus} onChange={handleChange} className="frappe-input w-full p-2">
              <option value="Not Started">Not Started</option>
              <option value="Ongoing">Ongoing</option>
              <option value="In Progress">In Progress</option>
              <option value="Completed">Completed</option>
              <option value="Delivered">Delivered</option>
              <option value="Delayed">Delayed</option>
              <option value="At Risk">At Risk</option>
            </select>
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

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Acceptance Criteria</label>
            <textarea name="acceptanceCriteria" value={formData.acceptanceCriteria} onChange={handleChange} className="frappe-input w-full p-2 h-20" />
          </div>

          <div className="border-t border-gray-100 my-4 pt-4">
            <h3 className="text-sm font-semibold text-gray-900 mb-3">Finance & Payment</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Payment Milestone</label>
                <input type="text" name="paymentMilestone" value={formData.paymentMilestone} onChange={handleChange} className="frappe-input w-full p-2" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Payment Status</label>
                  <input type="text" name="paymentStatus" value={formData.paymentStatus} onChange={handleChange} className="frappe-input w-full p-2" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Invoice Date</label>
                  <input type="date" name="invoiceDate" value={formData.invoiceDate} onChange={handleChange} className="frappe-input w-full p-2" />
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="pt-4 mt-6 border-t border-gray-100 flex justify-end gap-3 sticky bottom-0 bg-white shadow-[0_-10px_10px_-10px_rgba(0,0,0,0.05)] py-2">
          <Button type="button" onClick={onClose} variant="secondary" disabled={loading}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={loading}>{loading ? 'Saving...' : 'Save Milestone'}</Button>
        </div>
      </form>
    </SideDrawer>
  );
}
