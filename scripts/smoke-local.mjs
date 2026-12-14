import assert from 'node:assert/strict';
const base = 'http://localhost:8089';
const call = async (path, { cookie, method = 'GET', body } = {}) => {
  const res = await fetch(base + path, { method, signal: AbortSignal.timeout(15000), headers: { ...(cookie ? { cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const text = await res.text();
  let data; try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data, cookie: res.headers.get('set-cookie')?.split(';')[0] };
};
const login = async identity => {
  const res = await call('/api/auth/demo', { method: 'POST', body: { identity } });
  assert.equal(res.status, 200, `demo login ${identity}: ${JSON.stringify(res.data)}`);
  assert.ok(res.cookie?.startsWith('lumina2_session='));
  return res.cookie;
};
assert.equal((await call('/api/health')).status, 200);
assert.match((await call('/')).data, /Lumina/);
assert.equal((await call('/api/projects')).status, 401);
for (const path of ['/api/sync', '/api/cron', '/api/auth/google']) assert.equal((await call(path, { method: 'POST' })).status, 403);
assert.equal((await call('/api/auth/demo', { method: 'POST', body: { identity: 'unknown' } })).status, 400);
const sessions = {};
for (const identity of ['admin', 'pmo', 'pm', 'employee']) {
  sessions[identity] = await login(identity);
  assert.equal((await call('/api/auth/me', { cookie: sessions[identity] })).status, 200);
}
const metrics = await call('/api/dashboard/metrics', { cookie: sessions.admin });
assert.ok(metrics.data.totalEmployees >= 4, 'dashboard must count seeded employees');
const availability = await call('/api/availability', { cookie: sessions.admin });
assert.ok(availability.data.length >= 4, 'capacity forecast must receive seeded employees');
assert.ok(availability.data.some(employee => employee.allocations.length > 0), 'capacity forecast must include demo allocations');
for (const path of ['/api/projects', '/api/employees', '/api/milestones', '/api/raid', '/api/allocations', '/api/budgets', '/api/expenses', '/api/payments', '/api/contracts', '/api/pnl', '/api/weekly-reports', '/api/logwork', '/api/actions', '/api/crm/opportunities', '/api/dashboard/metrics', '/api/project-health']) {
  const res = await call(path, { cookie: sessions.admin });
  assert.equal(res.status, 200, `${path}: ${JSON.stringify(res.data)}`);
}
const mine = await call('/api/my-allocations', { cookie: sessions.employee });
assert.equal(mine.status, 200); assert.equal(mine.data.employee.id, 'DEMO-EMPLOYEE');
assert.equal((await call('/api/budgets', { cookie: sessions.employee })).status, 403);
const payload = { projectId: 'DEMO-PROJECT-A', deliverableName: 'Smoke-only milestone' };
assert.equal((await call('/api/milestones', { cookie: sessions.employee, method: 'POST', body: payload })).status, 403);
const created = await call('/api/milestones', { cookie: sessions.pm, method: 'POST', body: payload });
assert.equal(created.status, 201, JSON.stringify(created.data));
try {
  const updated = await call(`/api/milestones/${created.data.id}`, { cookie: sessions.pm, method: 'PATCH', body: { deliverableName: 'Smoke milestone updated' } });
  assert.equal(updated.status, 200); assert.equal(updated.data.deliverableName, 'Smoke milestone updated');
} finally { assert.equal((await call(`/api/milestones/${created.data.id}`, { cookie: sessions.pm, method: 'DELETE' })).status, 204); }
const previousMessages = await fetch('http://localhost:8029/api/v1/messages').then(res => res.json());
const previousIds = new Set(previousMessages.messages.map(message => message.ID));
for (const weekReport of ['2026W43', '2026W44']) {
  const mail = await call('/api/projects/DEMO-PROJECT-A/weekly-reports/send', { cookie: sessions.pm, method: 'POST', body: { weekReport } });
  assert.equal(mail.status, 200, JSON.stringify(mail.data));
}
const reports = (await call('/api/weekly-reports', { cookie: sessions.admin })).data;
const report43 = reports.find(report => report.projectId === 'DEMO-PROJECT-A' && report.weekReport === '2026W43');
const report44 = reports.find(report => report.projectId === 'DEMO-PROJECT-A' && report.weekReport === '2026W44');
assert.ok(report43 && report44 && report43.id !== report44.id, 'different report weeks must persist independently');
assert.equal((await call('/api/settings/project-writeback-mode', { cookie: sessions.admin, method: 'PATCH', body: { mode: 'db_and_sheets' } })).status, 403);
assert.equal((await call('/api/rbac/roles/DEMO-ADMIN', { cookie: sessions.admin, method: 'PATCH', body: { role: 'Employee' } })).status, 403);
const messages = await fetch('http://localhost:8029/api/v1/messages', { signal: AbortSignal.timeout(10000) }).then(res => res.json());
assert.ok(messages.messages.some(message => !previousIds.has(message.ID) && message.Subject.includes('Demo Customer Portal')), 'report captured in local Mailpit');
assert.equal((await call('/api/auth/logout', { cookie: sessions.employee, method: 'POST' })).status, 200);
console.log('PASS: frontend, four demo roles, session, business reads, RBAC, milestone CRUD, blocked integrations, logout and local Mailpit delivery.');
