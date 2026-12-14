import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../lib/api';
import type { User, Permission } from '../context/authTypes';
interface LoginProps { setAuthState: (state: { user: User; permissions: Permission[] }) => void }
const identities = [['admin', 'Admin'], ['pmo', 'PMO'], ['pm', 'Project Manager'], ['employee', 'Employee']] as const;
export default function Login({ setAuthState }: LoginProps) {
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const login = async (identity: string) => {
    setError(''); setLoading(true);
    try {
      const res = await api.post('/api/auth/demo', { identity });
      setAuthState({ user: res.data.user, permissions: res.data.permissions || [] });
      navigate('/', { replace: true });
    } catch (error) {
      const value = error as { response?: { data?: { error?: { message?: string } } } };
      setError(value.response?.data?.error?.message || 'Cannot reach the local API. Start the sandbox and load the demo seed.');
    } finally { setLoading(false); }
  };
  return <main className="min-h-screen bg-slate-100 flex items-center justify-center p-6">
    <section className="bg-white rounded-xl shadow-sm p-8 w-full max-w-md">
      <p className="text-xs font-semibold tracking-widest text-indigo-600">LOCAL DEMO</p>
      <h1 className="text-3xl font-bold mt-3">Lumina</h1>
      <p className="text-slate-600 mt-3">Practice with synthetic projects and people. Choose a demo role to explore its permissions.</p>
      <div className="grid grid-cols-2 gap-3 mt-6">{identities.map(([identity, label]) =>
        <button key={identity} disabled={loading} onClick={() => void login(identity)} className="rounded-lg bg-indigo-600 text-white p-3 disabled:opacity-50">{label}</button>)}</div>
      {loading && <p role="status" className="mt-4">Signing in...</p>}
      {error && <p role="alert" className="mt-4 text-red-700">{error}</p>}
      <p className="mt-6 text-xs text-slate-500">Demo accounts have no passwords. Run this workspace on your own machine only.</p>
    </section>
  </main>;
}
