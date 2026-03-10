'use client';

import { useState, useEffect } from 'react';
import { 
  Key, Plus, RefreshCw, Trash2, Pause, Play, Clock, 
  Shield, AlertCircle, Copy, Eye, EyeOff, BarChart3,
  RotateCcw, Calendar, Activity
} from 'lucide-react';

interface APIKey {
  id: string;
  tenant_id: string;
  key_prefix: string;
  key_type: 'permanent' | 'temporary' | 'rotating' | 'ephemeral';
  status: 'active' | 'expired' | 'revoked' | 'suspended' | 'rotated';
  created_at: string;
  expires_at: string | null;
  last_used_at: string | null;
  usage_count: number;
  rate_limit_per_minute: number;
  max_usage_limit: number | null;
  metadata: {
    label?: string;
    revoked_reason?: string;
    suspended_reason?: string;
    rotated_from?: string;
    rotated_to?: string;
  };
  parent_key_id: string | null;
  is_valid: boolean;
}

interface KeyStats {
  total_keys: number;
  active_keys: number;
  expired_keys: number;
  revoked_keys: number;
  suspended_keys: number;
  rotated_keys: number;
  circular_pool_size: number;
  total_usage: number;
  keys_by_type: {
    permanent: number;
    temporary: number;
    rotating: number;
    ephemeral: number;
  };
}

interface APIKeyManagerProps {
  tenantId: string;
  adminSecret: string;
  language?: 'ar' | 'en';
}

export function APIKeyManager({ tenantId, adminSecret, language = 'ar' }: APIKeyManagerProps) {
  const [keys, setKeys] = useState<APIKey[]>([]);
  const [stats, setStats] = useState<KeyStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [showGenerateModal, setShowGenerateModal] = useState(false);
  const [showCircularModal, setShowCircularModal] = useState(false);
  const [generatedKey, setGeneratedKey] = useState<{raw_key: string; key: APIKey} | null>(null);
  const [showRawKey, setShowRawKey] = useState(false);
  const [copied, setCopied] = useState(false);

  // Form states
  const [keyLabel, setKeyLabel] = useState('');
  const [keyType, setKeyType] = useState<'permanent' | 'temporary' | 'rotating' | 'ephemeral'>('permanent');
  const [expiresInDays, setExpiresInDays] = useState<number | ''>('');
  const [maxUsageLimit, setMaxUsageLimit] = useState<number | ''>('');
  const [rateLimit, setRateLimit] = useState(60);
  const [autoRotate, setAutoRotate] = useState(false);
  const [poolSize, setPoolSize] = useState(5);
  const [rotationInterval, setRotationInterval] = useState(24);

  const isRTL = language === 'ar';
  const t = {
    ar: {
      title: 'إدارة مفاتيح API',
      subtitle: 'إنشاء وإدارة مفاتيح API للعملاء',
      generateKey: 'إنشاء مفتاح جديد',
      generateCircular: 'إنشاء مجموعة دوارة',
      keyLabel: 'اسم المفتاح',
      keyType: 'نوع المفتاح',
      permanent: 'دائم',
      temporary: 'مؤقت',
      rotating: 'دوار',
      ephemeral: 'مؤقت قصير',
      expiresIn: 'ينتهي بعد (أيام)',
      maxUsage: 'حد الاستخدام',
      rateLimit: 'حد الطلبات/دقيقة',
      autoRotate: 'تدوير تلقائي',
      poolSize: 'حجم المجموعة',
      rotationInterval: 'فترة التدوير (ساعة)',
      cancel: 'إلغاء',
      create: 'إنشاء',
      copy: 'نسخ',
      copied: 'تم النسخ!',
      showKey: 'إظهار المفتاح',
      hideKey: 'إخفاء المفتاح',
      warning: '⚠️ انسخ هذا المفتاح الآن! لن يُعرض مرة أخرى.',
      stats: 'الإحصائيات',
      totalKeys: 'إجمالي المفاتيح',
      activeKeys: 'نشطة',
      expiredKeys: 'منتهية',
      revokedKeys: 'ملغاة',
      actions: 'الإجراءات',
      revoke: 'إلغاء',
      suspend: 'تعليق',
      reactivate: 'تفعيل',
      rotate: 'تدوير',
      extend: 'تمديد',
      status: 'الحالة',
      usage: 'الاستخدام',
      lastUsed: 'آخر استخدام',
      created: 'تاريخ الإنشاء',
      expires: 'تاريخ الانتهاء',
    },
    en: {
      title: 'API Key Management',
      subtitle: 'Generate and manage API keys for customers',
      generateKey: 'Generate New Key',
      generateCircular: 'Generate Circular Pool',
      keyLabel: 'Key Label',
      keyType: 'Key Type',
      permanent: 'Permanent',
      temporary: 'Temporary',
      rotating: 'Rotating',
      ephemeral: 'Ephemeral',
      expiresIn: 'Expires In (days)',
      maxUsage: 'Max Usage Limit',
      rateLimit: 'Rate Limit/min',
      autoRotate: 'Auto Rotate',
      poolSize: 'Pool Size',
      rotationInterval: 'Rotation Interval (hours)',
      cancel: 'Cancel',
      create: 'Create',
      copy: 'Copy',
      copied: 'Copied!',
      showKey: 'Show Key',
      hideKey: 'Hide Key',
      warning: '⚠️ Copy this key now! It will never be shown again.',
      stats: 'Statistics',
      totalKeys: 'Total Keys',
      activeKeys: 'Active',
      expiredKeys: 'Expired',
      revokedKeys: 'Revoked',
      actions: 'Actions',
      revoke: 'Revoke',
      suspend: 'Suspend',
      reactivate: 'Reactivate',
      rotate: 'Rotate',
      extend: 'Extend',
      status: 'Status',
      usage: 'Usage',
      lastUsed: 'Last Used',
      created: 'Created',
      expires: 'Expires',
    }
  }[language];

  useEffect(() => {
    fetchKeys();
    fetchStats();
  }, [tenantId]);

  const fetchKeys = async () => {
    try {
      const response = await fetch(`/admin/keys/tenant/${tenantId}?include_expired=true`, {
        headers: { 'X-Admin-Secret': adminSecret }
      });
      if (response.ok) {
        const data = await response.json();
        setKeys(data);
      }
    } catch (error) {
      console.error('Failed to fetch keys:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchStats = async () => {
    try {
      const response = await fetch(`/admin/keys/stats/${tenantId}`, {
        headers: { 'X-Admin-Secret': adminSecret }
      });
      if (response.ok) {
        const data = await response.json();
        setStats(data);
      }
    } catch (error) {
      console.error('Failed to fetch stats:', error);
    }
  };

  const generateKey = async () => {
    try {
      const response = await fetch('/admin/keys/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Admin-Secret': adminSecret
        },
        body: JSON.stringify({
          tenant_id: tenantId,
          label: keyLabel,
          key_type: keyType,
          expires_in_days: expiresInDays || null,
          max_usage_limit: maxUsageLimit || null,
          rate_limit_per_minute: rateLimit,
          auto_rotate: autoRotate,
          pool_size: poolSize,
          rotation_interval_hours: rotationInterval
        })
      });

      if (response.ok) {
        const data = await response.json();
        setGeneratedKey({ raw_key: data.raw_key, key: data });
        setShowGenerateModal(false);
        fetchKeys();
        fetchStats();
      }
    } catch (error) {
      console.error('Failed to generate key:', error);
    }
  };

  const generateCircularPool = async () => {
    try {
      const response = await fetch('/admin/keys/generate-circular-pool', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Admin-Secret': adminSecret
        },
        body: JSON.stringify({
          tenant_id: tenantId,
          pool_size: poolSize,
          rotation_interval_hours: rotationInterval,
          expires_in_days: expiresInDays || 30
        })
      });

      if (response.ok) {
        setShowCircularModal(false);
        fetchKeys();
        fetchStats();
        alert(language === 'ar' 
          ? `تم إنشاء ${poolSize} مفاتيح في المجموعة الدوارة`
          : `Created ${poolSize} keys in circular pool`
        );
      }
    } catch (error) {
      console.error('Failed to generate circular pool:', error);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleAction = async (action: string, keyId: string) => {
    try {
      const response = await fetch(`/admin/keys/${keyId}/${action}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Admin-Secret': adminSecret
        }
      });

      if (response.ok) {
        fetchKeys();
        fetchStats();
      }
    } catch (error) {
      console.error(`Failed to ${action} key:`, error);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active': return 'bg-green-100 text-green-800';
      case 'expired': return 'bg-gray-100 text-gray-800';
      case 'revoked': return 'bg-red-100 text-red-800';
      case 'suspended': return 'bg-yellow-100 text-yellow-800';
      case 'rotated': return 'bg-blue-100 text-blue-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6" dir={isRTL ? 'rtl' : 'ltr'}>
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">{t.title}</h2>
          <p className="text-gray-500">{t.subtitle}</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setShowCircularModal(true)}
            className="flex items-center gap-2 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700"
          >
            <RotateCcw className="w-4 h-4" />
            {t.generateCircular}
          </button>
          <button
            onClick={() => setShowGenerateModal(true)}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
          >
            <Plus className="w-4 h-4" />
            {t.generateKey}
          </button>
        </div>
      </div>

      {/* Stats Cards */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white p-4 rounded-lg shadow-sm border">
            <div className="flex items-center gap-2 text-gray-500 mb-1">
              <Key className="w-4 h-4" />
              <span className="text-sm">{t.totalKeys}</span>
            </div>
            <div className="text-2xl font-bold">{stats.total_keys}</div>
          </div>
          <div className="bg-white p-4 rounded-lg shadow-sm border">
            <div className="flex items-center gap-2 text-green-600 mb-1">
              <Activity className="w-4 h-4" />
              <span className="text-sm">{t.activeKeys}</span>
            </div>
            <div className="text-2xl font-bold text-green-600">{stats.active_keys}</div>
          </div>
          <div className="bg-white p-4 rounded-lg shadow-sm border">
            <div className="flex items-center gap-2 text-red-500 mb-1">
              <AlertCircle className="w-4 h-4" />
              <span className="text-sm">{t.expiredKeys}</span>
            </div>
            <div className="text-2xl font-bold text-red-500">{stats.expired_keys}</div>
          </div>
          <div className="bg-white p-4 rounded-lg shadow-sm border">
            <div className="flex items-center gap-2 text-blue-500 mb-1">
              <BarChart3 className="w-4 h-4" />
              <span className="text-sm">{language === 'ar' ? 'إجمالي الاستخدام' : 'Total Usage'}</span>
            </div>
            <div className="text-2xl font-bold">{stats.total_usage}</div>
          </div>
        </div>
      )}

      {/* Keys Table */}
      <div className="bg-white rounded-lg shadow-sm border overflow-hidden">
        <table className="w-full">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">{t.keyLabel}</th>
              <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">{t.keyType}</th>
              <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">{t.status}</th>
              <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">{t.usage}</th>
              <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">{t.expires}</th>
              <th className="px-4 py-3 text-left text-sm font-medium text-gray-700">{t.actions}</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {keys.map((key) => (
              <tr key={key.id} className="hover:bg-gray-50">
                <td className="px-4 py-3">
                  <div>
                    <div className="font-medium">{key.metadata.label || key.key_prefix}</div>
                    <div className="text-xs text-gray-500 font-mono">{key.key_prefix}</div>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <span className="px-2 py-1 text-xs rounded-full bg-gray-100">
                    {t[key.key_type]}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <span className={`px-2 py-1 text-xs rounded-full ${getStatusColor(key.status)}`}>
                    {key.status}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <div className="text-sm">
                    {key.usage_count}
                    {key.max_usage_limit && <span className="text-gray-500"> / {key.max_usage_limit}</span>}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div className="text-sm text-gray-600">
                    {key.expires_at 
                      ? new Date(key.expires_at).toLocaleDateString()
                      : (language === 'ar' ? 'لا تنتهي' : 'Never')
                    }
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div className="flex gap-1">
                    {key.status === 'active' && (
                      <>
                        <button
                          onClick={() => handleAction('suspend', key.id)}
                          className="p-1 text-yellow-600 hover:bg-yellow-50 rounded"
                          title={t.suspend}
                        >
                          <Pause className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleAction('rotate', key.id)}
                          className="p-1 text-blue-600 hover:bg-blue-50 rounded"
                          title={t.rotate}
                        >
                          <RefreshCw className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleAction('revoke', key.id)}
                          className="p-1 text-red-600 hover:bg-red-50 rounded"
                          title={t.revoke}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                    {key.status === 'suspended' && (
                      <button
                        onClick={() => handleAction('reactivate', key.id)}
                        className="p-1 text-green-600 hover:bg-green-50 rounded"
                        title={t.reactivate}
                      >
                        <Play className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Generate Key Modal */}
      {showGenerateModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md">
            <h3 className="text-lg font-bold mb-4">{t.generateKey}</h3>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">{t.keyLabel}</label>
                <input
                  type="text"
                  value={keyLabel}
                  onChange={(e) => setKeyLabel(e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg"
                  placeholder={language === 'ar' ? 'مثال: مفتاح المستشفى الرئيسي' : 'e.g., Main Hospital Key'}
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">{t.keyType}</label>
                <select
                  value={keyType}
                  onChange={(e) => setKeyType(e.target.value as any)}
                  className="w-full px-3 py-2 border rounded-lg"
                >
                  <option value="permanent">{t.permanent}</option>
                  <option value="temporary">{t.temporary}</option>
                  <option value="rotating">{t.rotating}</option>
                  <option value="ephemeral">{t.ephemeral}</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1">{t.expiresIn}</label>
                  <input
                    type="number"
                    value={expiresInDays}
                    onChange={(e) => setExpiresInDays(e.target.value ? parseInt(e.target.value) : '')}
                    className="w-full px-3 py-2 border rounded-lg"
                    placeholder={language === 'ar' ? 'بدون' : 'None'}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">{t.rateLimit}</label>
                  <input
                    type="number"
                    value={rateLimit}
                    onChange={(e) => setRateLimit(parseInt(e.target.value))}
                    className="w-full px-3 py-2 border rounded-lg"
                  />
                </div>
              </div>

              {keyType === 'temporary' && (
                <div>
                  <label className="block text-sm font-medium mb-1">{t.maxUsage}</label>
                  <input
                    type="number"
                    value={maxUsageLimit}
                    onChange={(e) => setMaxUsageLimit(e.target.value ? parseInt(e.target.value) : '')}
                    className="w-full px-3 py-2 border rounded-lg"
                    placeholder={language === 'ar' ? 'غير محدود' : 'Unlimited'}
                  />
                </div>
              )}

              {(keyType === 'rotating' || keyType === 'ephemeral') && (
                <>
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={autoRotate}
                      onChange={(e) => setAutoRotate(e.target.checked)}
                      className="rounded"
                    />
                    <label className="text-sm">{t.autoRotate}</label>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium mb-1">{t.poolSize}</label>
                      <input
                        type="number"
                        value={poolSize}
                        onChange={(e) => setPoolSize(parseInt(e.target.value))}
                        className="w-full px-3 py-2 border rounded-lg"
                        min={2}
                        max={10}
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1">{t.rotationInterval}</label>
                      <input
                        type="number"
                        value={rotationInterval}
                        onChange={(e) => setRotationInterval(parseInt(e.target.value))}
                        className="w-full px-3 py-2 border rounded-lg"
                      />
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="flex gap-2 mt-6">
              <button
                onClick={() => setShowGenerateModal(false)}
                className="flex-1 py-2 px-4 bg-gray-200 text-gray-800 rounded-lg hover:bg-gray-300"
              >
                {t.cancel}
              </button>
              <button
                onClick={generateKey}
                className="flex-1 py-2 px-4 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
              >
                {t.create}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Circular Pool Modal */}
      {showCircularModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md">
            <h3 className="text-lg font-bold mb-4">{t.generateCircular}</h3>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">{t.poolSize}</label>
                <input
                  type="number"
                  value={poolSize}
                  onChange={(e) => setPoolSize(parseInt(e.target.value))}
                  className="w-full px-3 py-2 border rounded-lg"
                  min={2}
                  max={10}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">{t.rotationInterval}</label>
                <input
                  type="number"
                  value={rotationInterval}
                  onChange={(e) => setRotationInterval(parseInt(e.target.value))}
                  className="w-full px-3 py-2 border rounded-lg"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">{t.expiresIn}</label>
                <input
                  type="number"
                  value={expiresInDays}
                  onChange={(e) => setExpiresInDays(e.target.value ? parseInt(e.target.value) : '')}
                  className="w-full px-3 py-2 border rounded-lg"
                  placeholder="30"
                />
              </div>
            </div>

            <div className="flex gap-2 mt-6">
              <button
                onClick={() => setShowCircularModal(false)}
                className="flex-1 py-2 px-4 bg-gray-200 text-gray-800 rounded-lg hover:bg-gray-300"
              >
                {t.cancel}
              </button>
              <button
                onClick={generateCircularPool}
                className="flex-1 py-2 px-4 bg-purple-600 text-white rounded-lg hover:bg-purple-700"
              >
                {t.create}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Show Generated Key Modal */}
      {generatedKey && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-lg">
            <div className="flex items-center gap-2 text-yellow-600 mb-4">
              <AlertCircle className="w-5 h-5" />
              <span className="font-medium">{t.warning}</span>
            </div>
            
            <div className="bg-gray-900 text-green-400 p-4 rounded-lg font-mono text-sm break-all mb-4">
              {showRawKey ? generatedKey.raw_key : '•'.repeat(50)}
            </div>

            <div className="flex gap-2 mb-4">
              <button
                onClick={() => setShowRawKey(!showRawKey)}
                className="flex items-center gap-2 px-4 py-2 bg-gray-200 rounded-lg hover:bg-gray-300"
              >
                {showRawKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                {showRawKey ? t.hideKey : t.showKey}
              </button>
              <button
                onClick={() => copyToClipboard(generatedKey.raw_key)}
                className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
              >
                <Copy className="w-4 h-4" />
                {copied ? t.copied : t.copy}
              </button>
            </div>

            <button
              onClick={() => {
                setGeneratedKey(null);
                setShowRawKey(false);
              }}
              className="w-full py-2 px-4 bg-gray-200 text-gray-800 rounded-lg hover:bg-gray-300"
            >
              {language === 'ar' ? 'تم النسخ، أغلق هذه النافذة' : 'Copied, close this window'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
