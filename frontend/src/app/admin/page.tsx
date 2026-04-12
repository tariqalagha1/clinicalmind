'use client'
import { useState, useEffect, useCallback } from 'react'
import {
  LayoutDashboard, Users, Key, Activity, ChevronDown, ChevronRight,
  RefreshCw, Plus, AlertCircle, CheckCircle, Shield, RotateCw,
  Pause, Play, Clock, TrendingUp, Building2, LogOut
} from 'lucide-react'
import { adminApi } from '@/lib/api'
import { MyAppAPIKeys } from '@/components/my-app-api-keys'

// ── Types ──────────────────────────────────────────────────────────

interface Stats {
  total_tenants: number
  active_tenants: number
  total_keys: number
  active_keys: number
  total_api_calls: number
  plan_breakdown: Record<string, number>
}

interface Tenant {
  tenant_id: string
  name: string
  name_ar: string
  slug: string
  plan: string
  is_active: boolean
  active_keys: number
  created_at: string
}

interface AuditEntry {
  action: string
  detail: string
  timestamp: string
}

const PLANS = ['starter', 'pro', 'enterprise']
const PLAN_COLORS: Record<string, string> = {
  starter:    'bg-gray-100 text-gray-700',
  pro:        'bg-blue-100 text-blue-700',
  enterprise: 'bg-purple-100 text-purple-700',
}

// ── Secret Gate ────────────────────────────────────────────────────

function SecretGate({ onAuth }: { onAuth: (s: string) => void }) {
  const [val, setVal]   = useState('')
  const [err, setErr]   = useState(false)

  const tryLogin = () => {
    if (!val.trim()) { setErr(true); return }
    // We'll validate by hitting /admin/stats — the page handles wrong secrets
    onAuth(val.trim())
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-800 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-8">
        <div className="w-14 h-14 bg-blue-600 rounded-xl flex items-center justify-center mx-auto mb-5">
          <Shield className="w-7 h-7 text-white" />
        </div>
        <h1 className="text-xl font-bold text-gray-900 text-center mb-1">ClinicalMind Admin</h1>
        <p className="text-sm text-gray-500 text-center mb-6">Enter your admin secret to continue</p>
        <input
          type="password"
          value={val}
          onChange={e => { setVal(e.target.value); setErr(false) }}
          onKeyDown={e => e.key === 'Enter' && tryLogin()}
          placeholder="Admin secret"
          className={`w-full px-4 py-3 border rounded-lg text-sm mb-4 focus:outline-none focus:ring-2 focus:ring-blue-500 ${err ? 'border-red-400' : 'border-gray-300'}`}
        />
        {err && <p className="text-red-500 text-xs mb-3">Secret is required</p>}
        <button
          onClick={tryLogin}
          className="w-full py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium text-sm"
        >
          Access Dashboard
        </button>
      </div>
    </div>
  )
}

// ── Stat Card ──────────────────────────────────────────────────────

function StatCard({ label, value, icon: Icon, color }: { label: string; value: number | string; icon: React.ElementType; color: string }) {
  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 flex items-center gap-4">
      <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${color}`}>
        <Icon className="w-6 h-6" />
      </div>
      <div>
        <p className="text-2xl font-bold text-gray-900">{value}</p>
        <p className="text-sm text-gray-500">{label}</p>
      </div>
    </div>
  )
}

// ── Create Tenant Modal ────────────────────────────────────────────

function CreateTenantModal({
  secret,
  onClose,
  onCreated,
}: { secret: string; onClose: () => void; onCreated: () => void }) {
  const [form, setForm]   = useState({ name: '', name_ar: '', slug: '', plan: 'starter' })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handle = async () => {
    if (!form.name || !form.slug) { setError('Name and slug are required'); return }
    setLoading(true)
    const { error } = await adminApi.createTenant(secret, form)
    setLoading(false)
    if (error) { setError(error); return }
    onCreated()
    onClose()
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6">
        <h3 className="text-lg font-bold text-gray-900 mb-5">New Tenant</h3>
        {error && <p className="text-red-600 text-sm bg-red-50 rounded-lg p-3 mb-4">{error}</p>}
        <div className="space-y-3">
          {[
            { label: 'Hospital Name (EN) *', key: 'name', placeholder: 'King Fahad Hospital' },
            { label: 'Hospital Name (AR)', key: 'name_ar', placeholder: 'مستشفى الملك فهد' },
            { label: 'Slug (unique ID) *', key: 'slug', placeholder: 'king-fahad' },
          ].map(f => (
            <div key={f.key}>
              <label className="block text-xs font-medium text-gray-600 mb-1">{f.label}</label>
              <input
                type="text"
                value={(form as Record<string, string>)[f.key]}
                onChange={e => setForm(p => ({ ...p, [f.key]: e.target.value }))}
                placeholder={f.placeholder}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
          ))}
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Plan</label>
            <select
              value={form.plan}
              onChange={e => setForm(p => ({ ...p, plan: e.target.value }))}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500"
            >
              {PLANS.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
        </div>
        <div className="flex gap-2 mt-6">
          <button onClick={onClose} className="flex-1 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 text-sm">Cancel</button>
          <button
            onClick={handle}
            disabled={loading}
            className="flex-1 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 flex items-center justify-center gap-2 text-sm"
          >
            {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            Create
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Audit Log Panel ────────────────────────────────────────────────

function AuditPanel({ secret, tenantId }: { secret: string; tenantId: string }) {
  const [logs, setLogs]     = useState<AuditEntry[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    setLoading(true)
    adminApi.getAuditLog(secret, tenantId).then(({ data }) => {
      setLogs(data ?? [])
      setLoading(false)
    })
  }, [secret, tenantId])

  if (loading) return <div className="py-4 text-center text-gray-400 text-sm"><RefreshCw className="w-4 h-4 animate-spin inline" /></div>
  if (!logs.length) return <p className="text-sm text-gray-400 py-3">No audit events yet.</p>

  const ACTION_COLOR: Record<string, string> = {
    key_created:    'text-green-600',
    key_revoked:    'text-red-600',
    key_rotated:    'text-blue-600',
    key_suspended:  'text-orange-600',
    key_reactivated:'text-teal-600',
    expiry_extended:'text-purple-600',
  }

  return (
    <div className="space-y-1 max-h-48 overflow-y-auto pr-1">
      {logs.map((l, i) => (
        <div key={i} className="flex items-start gap-3 text-xs py-1.5 border-b border-gray-50 last:border-0">
          <span className={`font-semibold shrink-0 ${ACTION_COLOR[l.action] ?? 'text-gray-600'}`}>{l.action}</span>
          <span className="text-gray-500 flex-1">{l.detail}</span>
          <span className="text-gray-400 shrink-0">{new Date(l.timestamp).toLocaleString()}</span>
        </div>
      ))}
    </div>
  )
}

// ── Tenant Row ─────────────────────────────────────────────────────

function TenantRow({
  tenant,
  secret,
  onRefresh,
}: { tenant: Tenant; secret: string; onRefresh: () => void }) {
  const [expanded, setExpanded]   = useState(false)
  const [showAudit, setShowAudit] = useState(false)
  const [loading, setLoading]     = useState(false)
  const [msg, setMsg]             = useState<string | null>(null)

  const act = async (fn: () => Promise<{ error?: string }>, successMsg: string) => {
    setLoading(true)
    const { error } = await fn()
    setLoading(false)
    if (error) setMsg(`Error: ${error}`)
    else { setMsg(successMsg); setTimeout(() => setMsg(null), 3000); onRefresh() }
  }

  return (
    <div className="border border-gray-200 rounded-xl overflow-hidden">
      {/* Tenant header row */}
      <div
        className="flex items-center gap-3 px-4 py-3 bg-white hover:bg-gray-50 cursor-pointer"
        onClick={() => setExpanded(e => !e)}
      >
        <div className={`w-2 h-2 rounded-full shrink-0 ${tenant.is_active ? 'bg-green-500' : 'bg-gray-300'}`} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-semibold text-gray-900 text-sm">{tenant.name}</span>
            {tenant.name_ar && <span className="text-gray-400 text-sm">{tenant.name_ar}</span>}
            <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${PLAN_COLORS[tenant.plan] ?? 'bg-gray-100 text-gray-600'}`}>
              {tenant.plan}
            </span>
            {!tenant.is_active && <span className="px-2 py-0.5 rounded-full text-xs bg-red-100 text-red-700">suspended</span>}
          </div>
          <p className="text-xs text-gray-400 mt-0.5">{tenant.slug} · {tenant.active_keys} active keys · created {new Date(tenant.created_at).toLocaleDateString()}</p>
        </div>
        {expanded ? <ChevronDown className="w-4 h-4 text-gray-400 shrink-0" /> : <ChevronRight className="w-4 h-4 text-gray-400 shrink-0" />}
      </div>

      {/* Expanded panel */}
      {expanded && (
        <div className="bg-gray-50 border-t border-gray-200 px-4 py-4 space-y-4">
          {msg && (
            <div className={`text-xs px-3 py-2 rounded-lg flex items-center gap-2 ${msg.startsWith('Error') ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-700'}`}>
              {msg.startsWith('Error') ? <AlertCircle className="w-3 h-3" /> : <CheckCircle className="w-3 h-3" />}
              {msg}
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-wrap gap-2">
            {/* Plan selector */}
            <select
              defaultValue={tenant.plan}
              onChange={e => act(() => adminApi.changePlan(secret, tenant.tenant_id, e.target.value), `Plan changed to ${e.target.value}`)}
              disabled={loading}
              className="px-3 py-1.5 border border-gray-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
            >
              {PLANS.map(p => <option key={p} value={p}>{p}</option>)}
            </select>

            {tenant.is_active ? (
              <button
                onClick={() => act(() => adminApi.suspendTenant(secret, tenant.tenant_id), 'Tenant suspended')}
                disabled={loading}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-red-50 text-red-700 rounded-lg text-xs hover:bg-red-100 disabled:opacity-50"
              >
                <Pause className="w-3 h-3" />Suspend
              </button>
            ) : (
              <button
                onClick={() => act(() => adminApi.reactivateTenant(secret, tenant.tenant_id), 'Tenant reactivated')}
                disabled={loading}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-green-50 text-green-700 rounded-lg text-xs hover:bg-green-100 disabled:opacity-50"
              >
                <Play className="w-3 h-3" />Reactivate
              </button>
            )}

            <button
              onClick={() => setShowAudit(a => !a)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 text-gray-700 rounded-lg text-xs hover:bg-gray-200"
            >
              <Activity className="w-3 h-3" />{showAudit ? 'Hide' : 'Audit'} Log
            </button>
          </div>

          {/* Audit log */}
          {showAudit && <AuditPanel secret={secret} tenantId={tenant.tenant_id} />}

          {/* Key management */}
          <div className="bg-white rounded-xl border border-gray-200 p-4">
            <MyAppAPIKeys adminSecret={secret} tenantId={tenant.tenant_id} language="en" />
          </div>
        </div>
      )}
    </div>
  )
}

// ── Main Admin Dashboard ───────────────────────────────────────────

export default function AdminDashboard() {
  const [secret, setSecret]       = useState<string | null>(null)
  const [stats, setStats]         = useState<Stats | null>(null)
  const [tenants, setTenants]     = useState<Tenant[]>([])
  const [loading, setLoading]     = useState(false)
  const [authError, setAuthError] = useState<string | null>(null)
  const [showCreate, setShowCreate] = useState(false)
  const [search, setSearch]       = useState('')
  const [planFilter, setPlanFilter] = useState('all')

  const loadAll = useCallback(async (s: string) => {
    setLoading(true)
    const [statsRes, tenantsRes] = await Promise.all([
      adminApi.getStats(s),
      adminApi.listTenants(s),
    ])
    setLoading(false)
    if (statsRes.error) {
      setAuthError(statsRes.error.includes('403') || statsRes.error.includes('Invalid') ? 'Invalid admin secret' : statsRes.error)
      setSecret(null)
      return
    }
    setAuthError(null)
    setStats(statsRes.data ?? null)
    setTenants(tenantsRes.data ?? [])
  }, [])

  const handleAuth = (s: string) => {
    setSecret(s)
    loadAll(s)
  }

  // Restore from sessionStorage on mount
  useEffect(() => {
    const saved = sessionStorage.getItem('cm_admin_secret')
    if (saved) handleAuth(saved)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (secret) sessionStorage.setItem('cm_admin_secret', secret)
  }, [secret])

  const handleLogout = () => {
    sessionStorage.removeItem('cm_admin_secret')
    setSecret(null)
    setStats(null)
    setTenants([])
  }

  if (!secret) return <SecretGate onAuth={handleAuth} />

  // Auth error — wrong secret
  if (authError) return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-800 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-8 text-center">
        <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
        <h2 className="font-bold text-gray-900 mb-2">Access Denied</h2>
        <p className="text-sm text-gray-500 mb-5">{authError}</p>
        <button onClick={() => setSecret(null)} className="w-full py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700">Try Again</button>
      </div>
    </div>
  )

  const filtered = tenants
    .filter(t => planFilter === 'all' || t.plan === planFilter)
    .filter(t => !search || t.name.toLowerCase().includes(search.toLowerCase()) || t.slug.includes(search.toLowerCase()))

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Top nav */}
      <header className="bg-white border-b border-gray-200 px-6 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-blue-600 rounded-lg flex items-center justify-center">
              <LayoutDashboard className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="font-bold text-gray-900 text-sm">ClinicalMind Admin</h1>
              <p className="text-xs text-gray-400">SaaS Operations Dashboard</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => loadAll(secret)}
              disabled={loading}
              className="p-2 text-gray-500 hover:bg-gray-100 rounded-lg disabled:opacity-50"
              title="Refresh"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 px-3 py-1.5 text-gray-600 hover:bg-gray-100 rounded-lg text-xs"
            >
              <LogOut className="w-4 h-4" />Logout
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8 space-y-8">
        {/* Stats grid */}
        {stats && (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
            <StatCard label="Total Tenants"   value={stats.total_tenants}   icon={Building2}   color="bg-blue-50 text-blue-600" />
            <StatCard label="Active Tenants"  value={stats.active_tenants}  icon={CheckCircle} color="bg-green-50 text-green-600" />
            <StatCard label="Total Keys"      value={stats.total_keys}      icon={Key}         color="bg-indigo-50 text-indigo-600" />
            <StatCard label="Active Keys"     value={stats.active_keys}     icon={Shield}      color="bg-teal-50 text-teal-600" />
            <StatCard label="Total API Calls" value={stats.total_api_calls} icon={TrendingUp}  color="bg-orange-50 text-orange-600" />
          </div>
        )}

        {/* Plan breakdown */}
        {stats && (
          <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
            <h2 className="text-sm font-semibold text-gray-700 mb-4">Plan Distribution</h2>
            <div className="flex gap-6 flex-wrap">
              {Object.entries(stats.plan_breakdown).map(([plan, count]) => (
                <div key={plan} className="text-center">
                  <span className={`px-3 py-1 rounded-full text-xs font-semibold ${PLAN_COLORS[plan] ?? 'bg-gray-100 text-gray-600'}`}>{plan}</span>
                  <p className="text-2xl font-bold text-gray-900 mt-2">{count}</p>
                  <p className="text-xs text-gray-400">tenants</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tenants section */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 justify-between">
            <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
              <Users className="w-5 h-5 text-blue-600" />Tenants
              <span className="text-sm font-normal text-gray-400">({filtered.length})</span>
            </h2>
            <div className="flex items-center gap-2 flex-wrap">
              <input
                type="text"
                placeholder="Search tenants..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent w-44"
              />
              <select
                value={planFilter}
                onChange={e => setPlanFilter(e.target.value)}
                className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500"
              >
                <option value="all">All plans</option>
                {PLANS.map(p => <option key={p} value={p}>{p}</option>)}
              </select>
              <button
                onClick={() => setShowCreate(true)}
                className="flex items-center gap-1.5 px-4 py-1.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm"
              >
                <Plus className="w-4 h-4" />New Tenant
              </button>
            </div>
          </div>

          {loading && !tenants.length ? (
            <div className="py-12 text-center text-gray-400">
              <RefreshCw className="w-6 h-6 animate-spin mx-auto" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center bg-white rounded-xl border border-gray-200">
              <Building2 className="w-10 h-10 text-gray-300 mx-auto mb-3" />
              <p className="text-gray-500 font-medium">No tenants found</p>
              <p className="text-sm text-gray-400">Create your first hospital tenant to get started</p>
            </div>
          ) : (
            <div className="space-y-2">
              {filtered.map(t => (
                <TenantRow key={t.tenant_id} tenant={t} secret={secret} onRefresh={() => loadAll(secret)} />
              ))}
            </div>
          )}
        </div>
      </main>

      {/* Create Tenant Modal */}
      {showCreate && (
        <CreateTenantModal
          secret={secret}
          onClose={() => setShowCreate(false)}
          onCreated={() => loadAll(secret)}
        />
      )}
    </div>
  )
}
