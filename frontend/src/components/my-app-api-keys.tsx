'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  Key, Copy, CheckCircle, AlertCircle,
  Trash2, RefreshCw, Plus, Hash, Calendar,
  Clock, Code
} from 'lucide-react';
import { adminApi } from '@/lib/api';

interface BackendKey {
  key_id: string;
  label: string;
  key_prefix: string;
  permissions: string[];
  is_active: boolean;
  calls_total: number;
  last_used_at: string;
  expires_at: string;
  created_at: string;
}

interface MyAppAPIKeysProps {
  adminSecret: string;
  tenantId: string;
  language?: 'ar' | 'en';
}

export function MyAppAPIKeys({ adminSecret, tenantId, language = 'ar' }: MyAppAPIKeysProps) {
  const [keys, setKeys]               = useState<BackendKey[]>([]);
  const [loading, setLoading]         = useState(false);
  const [message, setMessage]         = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [showGenerate, setShowGenerate] = useState(false);
  const [newRawKey, setNewRawKey]     = useState<string | null>(null);
  const [revokeId, setRevokeId]       = useState<string | null>(null);
  const [copiedId, setCopiedId]       = useState<string | null>(null);
  const [generateForm, setGenerateForm] = useState({ label: '', expiresInDays: '' });

  const isRTL = language === 'ar';

  const t = {
    ar: {
      title: 'مفاتيح API الخاصة بالمستأجر',
      generateNew: 'إنشاء مفتاح جديد',
      keyName: 'اسم المفتاح',
      enterKeyName: 'مثال: تكامل HIS',
      expiresIn: 'ينتهي خلال (أيام)',
      neverExpires: 'لا ينتهي أبداً',
      generate: 'إنشاء',
      generating: 'جارٍ الإنشاء...',
      cancel: 'إلغاء',
      yourNewKey: 'مفتاحك الجديد — احفظه الآن',
      saveKeyWarning: 'لن تتمكن من رؤية هذا المفتاح مرة أخرى!',
      iSavedIt: 'تم الحفظ',
      copyKey: 'نسخ المفتاح',
      keyCopied: 'تم النسخ!',
      noKeys: 'لا توجد مفاتيح',
      createFirst: 'أنشئ مفتاحك الأول',
      active: 'نشط',
      inactive: 'معطّل',
      calls: 'مكالمة',
      lastUsed: 'آخر استخدام',
      expires: 'ينتهي',
      never: 'لا ينتهي',
      revoke: 'إلغاء',
      confirmRevoke: 'هل تريد إلغاء هذا المفتاح؟',
      revokeWarning: 'لن يعمل المفتاح بعد الإلغاء.',
      keyRevoked: 'تم إلغاء المفتاح',
      apiEndpoint: 'نقطة النهاية',
      copy: 'نسخ',
      copied: 'تم!',
    },
    en: {
      title: 'Tenant API Keys',
      generateNew: 'Generate New Key',
      keyName: 'Key Label',
      enterKeyName: 'e.g., HIS Integration',
      expiresIn: 'Expires In (days)',
      neverExpires: 'Never expires',
      generate: 'Generate',
      generating: 'Generating...',
      cancel: 'Cancel',
      yourNewKey: 'Your New Key — Save It Now',
      saveKeyWarning: 'You will NOT be able to see this key again!',
      iSavedIt: 'I Saved It',
      copyKey: 'Copy Key',
      keyCopied: 'Copied!',
      noKeys: 'No API Keys',
      createFirst: 'Create your first key to get started',
      active: 'Active',
      inactive: 'Inactive',
      calls: 'calls',
      lastUsed: 'Last used',
      expires: 'Expires',
      never: 'Never',
      revoke: 'Revoke',
      confirmRevoke: 'Revoke this key?',
      revokeWarning: 'The key will stop working immediately.',
      keyRevoked: 'Key revoked',
      apiEndpoint: 'API Endpoint',
      copy: 'Copy',
      copied: 'Copied!',
    },
  }[language];

  const showMsg = (type: 'success' | 'error', text: string) => {
    setMessage({ type, text });
    setTimeout(() => setMessage(null), 3500);
  };

  const loadKeys = useCallback(async () => {
    setLoading(true);
    const { data, error } = await adminApi.listKeys(adminSecret, tenantId);
    if (error) showMsg('error', error);
    else setKeys((data ?? []).filter(k => k.is_active));
    setLoading(false);
  }, [adminSecret, tenantId]);

  useEffect(() => { loadKeys(); }, [loadKeys]);

  const handleGenerate = async () => {
    if (!generateForm.label.trim()) {
      showMsg('error', language === 'ar' ? 'أدخل اسم المفتاح' : 'Enter a key label');
      return;
    }
    setLoading(true);
    const { data, error } = await adminApi.generateKey(adminSecret, {
      tenant_id: tenantId,
      label: generateForm.label,
      expires_days: generateForm.expiresInDays ? Number(generateForm.expiresInDays) : undefined,
    });
    setLoading(false);
    if (error) { showMsg('error', error); return; }
    setNewRawKey(data!.raw_key);
    setShowGenerate(false);
    setGenerateForm({ label: '', expiresInDays: '' });
    await loadKeys();
  };

  const handleRevoke = async (keyId: string) => {
    setLoading(true);
    const { error } = await adminApi.revokeKey(adminSecret, keyId);
    setLoading(false);
    setRevokeId(null);
    if (error) showMsg('error', error);
    else { showMsg('success', t.keyRevoked); await loadKeys(); }
  };

  const copy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const apiEndpoint = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

  return (
    <div className="space-y-6" dir={isRTL ? 'rtl' : 'ltr'}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-gray-900">{t.title}</h2>
        <button
          onClick={() => setShowGenerate(true)}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm"
        >
          <Plus className="w-4 h-4" />
          {t.generateNew}
        </button>
      </div>

      {/* Feedback */}
      {message && (
        <div className={`p-3 rounded-lg flex items-center gap-2 text-sm ${
          message.type === 'success' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'
        }`}>
          {message.type === 'success' ? <CheckCircle className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          {message.text}
        </div>
      )}

      {/* API endpoint reference */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 flex items-center gap-3">
        <Code className="w-5 h-5 text-blue-600 shrink-0" />
        <code className="text-sm text-blue-800 flex-1 break-all">{apiEndpoint}</code>
        <button
          onClick={() => copy(apiEndpoint, 'ep')}
          className="px-3 py-1 bg-blue-600 text-white text-xs rounded hover:bg-blue-700"
        >
          {copiedId === 'ep' ? t.copied : t.copy}
        </button>
      </div>

      {/* Key list */}
      {loading && keys.length === 0 ? (
        <div className="py-8 text-center text-gray-400">
          <RefreshCw className="w-6 h-6 mx-auto animate-spin mb-2" />
        </div>
      ) : keys.length === 0 ? (
        <div className="text-center py-12 bg-gray-50 rounded-lg">
          <Key className="w-10 h-10 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500 font-medium">{t.noKeys}</p>
          <p className="text-sm text-gray-400">{t.createFirst}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {keys.map(k => (
            <div key={k.key_id} className="bg-white p-4 rounded-lg border border-gray-200 shadow-sm">
              <div className="flex justify-between items-start">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-semibold text-gray-900">{k.label}</span>
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${k.is_active ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'}`}>
                      {k.is_active ? t.active : t.inactive}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-3 text-xs text-gray-500 mt-1">
                    <span className="flex items-center gap-1">
                      <Key className="w-3 h-3" />{k.key_prefix}
                    </span>
                    <span className="flex items-center gap-1">
                      <Hash className="w-3 h-3" />{k.calls_total} {t.calls}
                    </span>
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3 h-3" />{new Date(k.created_at).toLocaleDateString()}
                    </span>
                    {k.expires_at && k.expires_at !== 'None' && (
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />{t.expires}: {new Date(k.expires_at).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                  <div className="flex gap-1 mt-2">
                    {(k.permissions || []).map(p => (
                      <span key={p} className="px-1.5 py-0.5 bg-gray-100 text-gray-600 text-xs rounded">{p}</span>
                    ))}
                  </div>
                </div>
                {k.is_active && (
                  <button
                    onClick={() => setRevokeId(k.key_id)}
                    className="p-2 text-red-500 hover:bg-red-50 rounded-lg ml-2"
                    title={t.revoke}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Generate Modal */}
      {showGenerate && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl p-6 w-full max-w-md shadow-xl">
            <h3 className="text-lg font-bold text-gray-900 mb-4">{t.generateNew}</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">{t.keyName} *</label>
                <input
                  type="text"
                  value={generateForm.label}
                  onChange={e => setGenerateForm(f => ({ ...f, label: e.target.value }))}
                  placeholder={t.enterKeyName}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">{t.expiresIn}</label>
                <input
                  type="number"
                  min="1"
                  value={generateForm.expiresInDays}
                  onChange={e => setGenerateForm(f => ({ ...f, expiresInDays: e.target.value }))}
                  placeholder={t.neverExpires}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
                />
              </div>
            </div>
            <div className="flex gap-2 mt-6">
              <button onClick={() => setShowGenerate(false)} className="flex-1 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 text-sm">
                {t.cancel}
              </button>
              <button
                onClick={handleGenerate}
                disabled={loading}
                className="flex-1 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 flex items-center justify-center gap-2 text-sm"
              >
                {loading ? <><RefreshCw className="w-4 h-4 animate-spin" />{t.generating}</> : <><Key className="w-4 h-4" />{t.generate}</>}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* New Key Reveal Modal */}
      {newRawKey && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl p-6 w-full max-w-md shadow-xl">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 bg-green-100 rounded-full flex items-center justify-center">
                <CheckCircle className="w-5 h-5 text-green-600" />
              </div>
              <h3 className="text-lg font-bold text-gray-900">{t.yourNewKey}</h3>
            </div>
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 mb-4 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-yellow-600 mt-0.5 shrink-0" />
              <p className="text-sm text-yellow-800">{t.saveKeyWarning}</p>
            </div>
            <div className="bg-gray-900 rounded-lg p-4 mb-4">
              <code className="text-green-400 text-sm font-mono break-all">{newRawKey}</code>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => copy(newRawKey, 'nk')}
                className="flex-1 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 flex items-center justify-center gap-2 text-sm"
              >
                {copiedId === 'nk' ? <CheckCircle className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copiedId === 'nk' ? t.keyCopied : t.copyKey}
              </button>
              <button
                onClick={() => setNewRawKey(null)}
                className="flex-1 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm"
              >
                {t.iSavedIt}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Revoke Modal */}
      {revokeId && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl p-6 w-full max-w-sm shadow-xl">
            <div className="flex items-center gap-2 text-red-600 mb-3">
              <AlertCircle className="w-5 h-5" />
              <h3 className="font-bold">{t.confirmRevoke}</h3>
            </div>
            <p className="text-sm text-gray-600 mb-5">{t.revokeWarning}</p>
            <div className="flex gap-2">
              <button onClick={() => setRevokeId(null)} className="flex-1 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 text-sm">
                {t.cancel}
              </button>
              <button
                onClick={() => handleRevoke(revokeId)}
                disabled={loading}
                className="flex-1 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 text-sm"
              >
                {t.revoke}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
