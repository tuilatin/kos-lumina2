import { useState, useEffect, useMemo, Dispatch, SetStateAction } from 'react';
import api from '../lib/api';
import { TrendingUp, DollarSign, Target, Users } from 'lucide-react';
import { toast } from 'react-hot-toast';
import DataTable from '../components/common/DataTable';
import type { DataTableColumn } from '../components/common/DataTable';
import FilterDropdown from '../components/common/FilterDropdown';
import type { CrmOpportunity } from '../types/api';

const fmtVnd = (v: string | number | null | undefined): string => {
  const n = parseFloat(String(v ?? ''));
  if (isNaN(n)) return '—';
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(0)}M`;
  return new Intl.NumberFormat('vi-VN').format(n);
};

const STAGE_ORDER = ['Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost'];
const STAGE_COLORS: Record<string, string> = {
  'Qualified':   'bg-blue-50 text-blue-700 border-blue-200',
  'Proposal':    'bg-indigo-50 text-indigo-700 border-indigo-200',
  'Negotiation': 'bg-orange-50 text-orange-700 border-orange-200',
  'Won':         'bg-green-50 text-green-700 border-green-200',
  'Lost':        'bg-red-50 text-red-700 border-red-200',
};

function ProbabilityBar({ pct }: { pct: number }) {
  const color = pct >= 70 ? 'bg-green-500' : pct >= 40 ? 'bg-yellow-400' : 'bg-red-400';
  return (
    <div className="flex items-center gap-2">
      <div className="w-16 h-1.5 rounded-full bg-gray-200 flex-shrink-0">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs font-mono font-semibold text-gray-600">{pct}%</span>
    </div>
  );
}

const toggleFilter =
  (setter: Dispatch<SetStateAction<string[]>>) =>
  (v: string): void => {
    if (v === '__CLEAR__') { setter([]); return; }
    setter(p => p.includes(v) ? p.filter(x => x !== v) : [...p, v]);
  };

export default function CrmPipeline() {
  const [data, setData] = useState<CrmOpportunity[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedStages, setSelectedStages] = useState<string[]>([]);
  const [selectedOwners, setSelectedOwners] = useState<string[]>([]);
  const [groupBy, setGroupBy] = useState<string | null>('stage');
  const [search, setSearch] = useState('');

  useEffect(() => {
    api.get('/api/crm/opportunities')
      .then(res => setData(res.data))
      .catch((err: unknown) => {
        const e = err as { response?: { data?: { error?: { message?: string } } } };
        toast.error(e?.response?.data?.error?.message || 'Failed to load CRM pipeline');
      })
      .finally(() => setLoading(false));
  }, []);

  const opts = useMemo(() => ({
    stages: [...new Set(data.map(r => r.stage).filter((v): v is string => Boolean(v)))].sort((a, b) => STAGE_ORDER.indexOf(a) - STAGE_ORDER.indexOf(b)),
    owners: [...new Set(data.map(r => r.ownerName).filter((v): v is string => Boolean(v)))].sort(),
  }), [data]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.filter(r => {
      if (selectedStages.length && !selectedStages.includes(r.stage || '')) return false;
      if (selectedOwners.length && !selectedOwners.includes(r.ownerName || '')) return false;
      if (q) {
        const hay = `${r.name || ''} ${r.ownerName || ''} ${r.crmId || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, selectedStages, selectedOwners, search]);

  const kpis = useMemo(() => {
    const active = filtered.filter(r => r.stage !== 'Lost' && r.stage !== 'Won');
    const won = filtered.filter(r => r.stage === 'Won');
    const totalPipeline = active.reduce((s, r) => s + (parseFloat(String(r.value ?? '')) || 0), 0);
    const weightedPipeline = active.reduce((s, r) => s + ((parseFloat(String(r.value ?? '')) || 0) * ((r.probability || 0) / 100)), 0);
    const totalWon = won.reduce((s, r) => s + (parseFloat(String(r.value ?? '')) || 0), 0);
    return { active: active.length, totalPipeline, weightedPipeline, totalWon, won: won.length };
  }, [filtered]);

  const columns: DataTableColumn[] = [
    { title: 'Opportunity', key: 'name', sortKey: 'name', className: 'w-64',
      render: r => <span className="font-medium text-gray-900 truncate block w-64" title={(r as unknown as CrmOpportunity).name || ''}>{(r as unknown as CrmOpportunity).name}</span> },
    { title: 'Stage', key: 'stage', sortKey: 'stage', render: r => {
      const row = r as unknown as CrmOpportunity;
      const cls = STAGE_COLORS[row.stage || ''] || 'bg-gray-100 text-gray-600 border-gray-200';
      return <span className={`px-2 py-0.5 rounded-full text-xs font-bold border ${cls}`}>{row.stage}</span>;
    }},
    { title: 'Probability', key: 'probability', sortKey: 'probability', render: r => {
      const pct = (r as unknown as CrmOpportunity).probability;
      return pct != null ? <ProbabilityBar pct={pct} /> : <span className="text-gray-300">—</span>;
    }},
    { title: 'Value (VND)', key: 'value', sortKey: 'value',
      render: r => <span className="font-mono font-bold text-green-700 text-sm">{fmtVnd((r as unknown as CrmOpportunity).value)}</span> },
    { title: 'Est. Cost (VND)', key: 'estimatedCost', sortKey: 'estimatedCost',
      render: r => <span className="font-mono text-sm text-gray-500">{fmtVnd((r as unknown as CrmOpportunity).estimatedCost)}</span> },
    { title: 'Weighted Value', key: '_weighted', sortKey: 'value', render: r => {
      const row = r as unknown as CrmOpportunity;
      const w = ((parseFloat(String(row.value ?? '')) || 0) * ((row.probability || 0) / 100));
      return <span className="font-mono text-sm text-indigo-600">{fmtVnd(w)}</span>;
    }},
    { title: 'Owner', key: 'ownerName', sortKey: 'ownerName',
      render: r => <span className="text-sm text-gray-600">{(r as unknown as CrmOpportunity).ownerName || '—'}</span> },
    { title: 'CRM ID', key: 'crmId', render: r => <span className="font-mono text-[10px] text-gray-400">{(r as unknown as CrmOpportunity).crmId}</span> },
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">CRM Pipeline</h1>
          <p className="text-sm text-gray-500 mt-1">Sales opportunities synced from Twenty CRM — stages, probability, and deal value.</p>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Active Deals', value: kpis.active, icon: <Target size={20} className="text-indigo-500" />, color: 'text-indigo-700' },
          { label: 'Total Pipeline', value: fmtVnd(kpis.totalPipeline), icon: <DollarSign size={20} className="text-green-500" />, color: 'text-green-700' },
          { label: 'Weighted Pipeline', value: fmtVnd(kpis.weightedPipeline), icon: <TrendingUp size={20} className="text-blue-500" />, color: 'text-blue-700' },
          { label: `Won (${kpis.won})`, value: fmtVnd(kpis.totalWon), icon: <Users size={20} className="text-emerald-500" />, color: 'text-emerald-700' },
        ].map(({ label, value, icon, color }) => (
          <div key={label} className="frappe-card p-4 flex items-center gap-4">
            <div className="p-2.5 bg-gray-50 rounded-lg">{icon}</div>
            <div>
              <p className="text-xs text-gray-400 uppercase tracking-wide">{label}</p>
              <p className={`text-xl font-bold mt-0.5 ${color}`}>{value}</p>
            </div>
          </div>
        ))}
      </div>

      {!loading && opts.stages.length > 0 && (
        <div className="frappe-card p-4">
          <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">Pipeline Funnel</p>
          <div className="flex items-end gap-2 h-16">
            {opts.stages.map(stage => {
              const count = filtered.filter(r => r.stage === stage).length;
              const total = filtered.length || 1;
              const pct = Math.round((count / total) * 100);
              const cls = STAGE_COLORS[stage] || 'bg-gray-100';
              return (
                <div key={stage} className="flex flex-col items-center gap-1 flex-1">
                  <span className="text-xs font-bold text-gray-700">{count}</span>
                  <div className="w-full rounded-t" style={{ height: `${Math.max(pct * 0.5, 4)}px` }} title={`${stage}: ${count}`}>
                    <div className={`w-full h-full rounded-t ${cls.split(' ')[0]}`} />
                  </div>
                  <span className="text-[10px] text-gray-400 text-center leading-tight truncate w-full text-center">{stage}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="frappe-card p-4 flex flex-wrap gap-3 items-center justify-between">
        <div className="flex flex-wrap gap-2 items-center">
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search opportunity, owner..."
            className="frappe-input h-8 py-0 px-3 text-sm w-52"
          />
          <FilterDropdown label="Stage" options={opts.stages} selectedValues={selectedStages} onToggle={toggleFilter(setSelectedStages)} />
          <FilterDropdown label="Owner" options={opts.owners} selectedValues={selectedOwners} onToggle={toggleFilter(setSelectedOwners)} />
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-gray-600">Group:</span>
          <select className="frappe-input h-8 py-0 px-2 text-sm bg-gray-50 w-36" value={groupBy || ''} onChange={e => setGroupBy(e.target.value || null)}>
            <option value="">None</option>
            <option value="stage">Stage</option>
            <option value="ownerName">Owner</option>
          </select>
        </div>
      </div>

      <DataTable columns={columns} data={filtered as never[]} isLoading={loading} groupBy={groupBy} />
    </div>
  );
}
