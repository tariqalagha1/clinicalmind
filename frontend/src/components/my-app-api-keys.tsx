'use client';

import { useState, useEffect } from 'react';
import { 
  Key, Eye, EyeOff, Copy, CheckCircle, AlertCircle, 
  Trash2, RefreshCw, Shield, Lock, Plus, Hash, Calendar, 
  Clock, Globe, Code, Terminal
} from 'lucide-react';

interface AppAPIKey {
  id: string;
  name: string;
  key: string;
  keyPrefix: string;
  createdAt: string;
  expiresAt?: string;
  lastUsedAt?: string;
  usageCount: number;
  maxUsage?: number;
  status: 'active' | 'expired' | 'revoked';
  permissions: string[];
}

interface MyAppAPIKeysProps {
  language?: 'ar' | 'en';
}

export function MyAppAPIKeys({ language = 'ar' }: MyAppAPIKeysProps) {
  const [apiKeys, setApiKeys] = useState<AppAPIKey[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [message, setMessage] = useState<{type: 'success' | 'error', text: string} | null>(null);
  const [showGenerate, setShowGenerate] = useState(false);
  const [showNewKey, setShowNewKey] = useState<AppAPIKey | null>(null);
  const [showConfirmRevoke, setShowConfirmRevoke] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  
  const [generateForm, setGenerateForm] = useState({
    name: '',
    expiresInDays: '',
    maxUsage: '',
    permissions: ['read'] as string[]
  });

  const isRTL = language === 'ar';
  
  const t = {
    ar: {
      title: 'مفاتيح API الخاصة بتطبيقي',
      subtitle: 'إنشاء وإدارة مفاتيح API للمطورين للاتصال بتطبيقك',
      description: 'استخدم هذه المفاتيح للسماح للتطبيقات الخارجية بالاتصال بـ ClinicalMind AI',
      generateNew: 'إنشاء مفتاح جديد',
      keyName: 'اسم المفتاح',
      enterKeyName: 'أدخل اسم المفتاح (مثال: تطبيق المستشفى)',
      expiresIn: 'ينتهي خلال (أيام)',
      neverExpires: 'لا ينتهي',
      maxUsage: 'عدد الاستخدامات الأقصى',
      unlimited: 'غير محدود',
      permissions: 'الصلاحيات',
      readOnly: 'قراءة فقط',
      readWrite: 'قراءة وكتابة',
      fullAccess: 'وصول كامل',
      generate: 'إنشاء المفتاح',
      generating: 'جاري الإنشاء...',
      cancel: 'إلغاء',
      yourNewKey: 'مفتاحك الجديد',
      copyKey: 'نسخ المفتاح',
      keyCopied: 'تم نسخ المفتاح!',
      important: 'مهم جداً',
      saveKeyWarning: 'احفظ هذا المفتاح الآن. لن تتمكن من رؤيته مرة أخرى!',
      iSavedIt: 'تم الحفظ',
      activeKeys: 'المفاتيح النشطة',
      noKeys: 'لا توجد مفاتيح API',
      createFirstKey: 'أنشئ مفتاحك الأول للبدء',
      keyName_col: 'الاسم',
      keyPrefix: 'البداية',
      created: 'تاريخ الإنشاء',
      expires: 'تاريخ الانتهاء',
      lastUsed: 'آخر استخدام',
      usage: 'الاستخدام',
      status: 'الحالة',
      actions: 'الإجراءات',
      active: 'نشط',
      expired: 'منتهي',
      revoked: 'ملغي',
      revoke: 'إلغاء',
      confirmRevoke: 'هل أنت متأكد من إلغاء هذا المفتاح؟',
      revokeWarning: 'لن يتمكن المطورون من استخدام هذا المفتاح بعد الإلغاء.',
      keyRevoked: 'تم إلغاء المفتاح بنجاح',
      usageCount: 'مرة استخدام',
      apiDocumentation: 'توثيق API',
      apiEndpoint: 'نقطة النهاية',
      howToUse: 'كيفية الاستخدام',
      copy: 'نسخ',
      copied: 'تم النسخ!',
    },
    en: {
      title: 'My App API Keys',
      subtitle: 'Generate and manage API keys for developers to connect to your app',
      description: 'Use these keys to allow external applications to connect to ClinicalMind AI',
      generateNew: 'Generate New Key',
      keyName: 'Key Name',
      enterKeyName: 'Enter key name (e.g., Hospital App)',
      expiresIn: 'Expires In (days)',
      neverExpires: 'Never expires',
      maxUsage: 'Max Usage Count',
      unlimited: 'Unlimited',
      permissions: 'Permissions',
      readOnly: 'Read Only',
      readWrite: 'Read & Write',
      fullAccess: 'Full Access',
      generate: 'Generate Key',
      generating: 'Generating...',
      cancel: 'Cancel',
      yourNewKey: 'Your New API Key',
      copyKey: 'Copy Key',
      keyCopied: 'Key copied!',
      important: 'Important',
      saveKeyWarning: 'Save this key now. You won\'t be able to see it again!',
      iSavedIt: 'I Saved It',
      activeKeys: 'Active Keys',
      noKeys: 'No API Keys',
      createFirstKey: 'Create your first key to get started',
      keyName_col: 'Name',
      keyPrefix: 'Prefix',
      created: 'Created',
      expires: 'Expires',
      lastUsed: 'Last Used',
      usage: 'Usage',
      status: 'Status',
      actions: 'Actions',
      active: 'Active',
      expired: 'Expired',
      revoked: 'Revoked',
      revoke: 'Revoke',
      confirmRevoke: 'Are you sure you want to revoke this key?',
      revokeWarning: 'Developers will no longer be able to use this key after revocation.',
      keyRevoked: 'Key revoked successfully',
      usageCount: 'uses',
      apiDocumentation: 'API Documentation',
      apiEndpoint: 'API Endpoint',
      howToUse: 'How to Use',
      copy: 'Copy',
      copied: 'Copied!',
    }
  }[language];

  // Load saved keys from localStorage on mount
  useEffect(() => {
    const savedKeys = localStorage.getItem('my_app_api_keys');
    if (savedKeys) {
      try {
        const parsed = JSON.parse(savedKeys);
        setApiKeys(parsed);
      } catch (e) {
        console.error('Failed to load saved keys');
      }
    }
  }, []);

  const generateKey = () => {
    if (!generateForm.name.trim()) {
      setMessage({ type: 'error', text: language === 'ar' ? 'يرجى إدخال اسم المفتاح' : 'Please enter key name' });
      setTimeout(() => setMessage(null), 3000);
      return;
    }

    setIsLoading(true);

    // Generate a random API key
    const prefix = 'cm';
    const randomPart = Array.from(crypto.getRandomValues(new Uint8Array(32)))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
    const fullKey = `${prefix}_${randomPart}`;
    const keyPrefix = `${prefix}_${randomPart.substring(0, 8)}...`;

    const newKey: AppAPIKey = {
      id: `key-${Date.now()}`,
      name: generateForm.name,
      key: fullKey,
      keyPrefix: keyPrefix,
      createdAt: new Date().toISOString(),
      expiresAt: generateForm.expiresInDays 
        ? new Date(Date.now() + parseInt(generateForm.expiresInDays) * 24 * 60 * 60 * 1000).toISOString()
        : undefined,
      usageCount: 0,
      maxUsage: generateForm.maxUsage ? parseInt(generateForm.maxUsage) : undefined,
      status: 'active',
      permissions: generateForm.permissions
    };

    // Save to localStorage
    const updatedKeys = [...apiKeys, newKey];
    localStorage.setItem('my_app_api_keys', JSON.stringify(updatedKeys));
    
    setApiKeys(updatedKeys);
    setShowNewKey(newKey);
    setShowGenerate(false);
    setGenerateForm({ name: '', expiresInDays: '', maxUsage: '', permissions: ['read'] });
    setIsLoading(false);
  };

  const revokeKey = (keyId: string) => {
    const updatedKeys = apiKeys.map(k => 
      k.id === keyId ? { ...k, status: 'revoked' as const } : k
    );
    
    localStorage.setItem('my_app_api_keys', JSON.stringify(updatedKeys));
    setApiKeys(updatedKeys);
    setShowConfirmRevoke(null);
    setMessage({ type: 'success', text: t.keyRevoked });
    setTimeout(() => setMessage(null), 3000);
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active': return 'bg-green-100 text-green-800';
      case 'expired': return 'bg-yellow-100 text-yellow-800';
      case 'revoked': return 'bg-red-100 text-red-800';
      default: return 'bg-gray-100 text-gray-600';
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case 'active': return t.active;
      case 'expired': return t.expired;
      case 'revoked': return t.revoked;
      default: return status;
    }
  };

  const activeKeys = apiKeys.filter(k => k.status === 'active');
  const apiEndpoint = 'https://api.clinicalmind.ai/v1';
  const exampleCode = `curl -X POST ${apiEndpoint}/notes/generate \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "patient_context": {...},
    "input_text": "..."
  }'`;

  return (
    <div className="space-y-6" dir={isRTL ? 'rtl' : 'ltr'}>
      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold text-gray-900">{t.title}</h2>
        <p className="text-gray-500">{t.subtitle}</p>
      </div>

      {/* Message */}
      {message && (
        <div className={`p-4 rounded-lg flex items-center gap-2 ${
          message.type === 'success' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'
        }`}>
          {message.type === 'success' ? <CheckCircle className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
          {message.text}
        </div>
      )}

      {/* API Documentation Card */}
      <div className="bg-blue-50 p-4 rounded-lg border border-blue-200">
        <div className="flex items-center gap-2 mb-3">
          <Code className="w-5 h-5 text-blue-600" />
          <h3 className="font-semibold text-blue-900">{t.apiDocumentation}</h3>
        </div>
        
        <div className="space-y-3">
          <div>
            <p className="text-sm text-blue-700 mb-1">{t.apiEndpoint}:</p>
            <div className="flex gap-2">
              <code className="flex-1 bg-white px-3 py-2 rounded text-sm font-mono text-blue-800">
                {apiEndpoint}
              </code>
              <button
                onClick={() => copyToClipboard(apiEndpoint, 'endpoint')}
                className="px-3 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
              >
                {copiedId === 'endpoint' ? t.copied : t.copy}
              </button>
            </div>
          </div>
          
          <div>
            <p className="text-sm text-blue-700 mb-1">{t.howToUse}:</p>
            <div className="relative">
              <pre className="bg-gray-900 text-green-400 px-4 py-3 rounded-lg text-xs overflow-x-auto">
                {exampleCode}
              </pre>
              <button
                onClick={() => copyToClipboard(exampleCode, 'code')}
                className="absolute top-2 right-2 p-1 bg-gray-700 text-white rounded hover:bg-gray-600"
              >
                {copiedId === 'code' ? <CheckCircle className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Generate New Key Button */}
      <div className="flex justify-end">
        <button
          onClick={() => setShowGenerate(true)}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
        >
          <Plus className="w-5 h-5" />
          {t.generateNew}
        </button>
      </div>

      {/* Active Keys Section */}
      <div>
        <h3 className="text-lg font-semibold text-gray-900 mb-4">{t.activeKeys}</h3>
        
        {apiKeys.length === 0 ? (
          <div className="text-center py-12 bg-gray-50 rounded-lg">
            <Key className="w-12 h-12 text-gray-300 mx-auto mb-4" />
            <p className="text-gray-500">{t.noKeys}</p>
            <p className="text-sm text-gray-400">{t.createFirstKey}</p>
          </div>
        ) : (
          <div className="space-y-3">
            {apiKeys.map((apiKey) => (
              <div key={apiKey.id} className="bg-white p-4 rounded-lg shadow-sm border border-gray-200">
                <div className="flex justify-between items-start">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <h4 className="font-semibold text-gray-900">{apiKey.name}</h4>
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${getStatusColor(apiKey.status)}`}>
                        {getStatusText(apiKey.status)}
                      </span>
                    </div>
                    
                    <div className="flex flex-wrap gap-4 text-sm text-gray-600">
                      <span className="flex items-center gap-1">
                        <Key className="w-4 h-4" />
                        {apiKey.keyPrefix}
                      </span>
                      
                      <span className="flex items-center gap-1">
                        <Calendar className="w-4 h-4" />
                        {new Date(apiKey.createdAt).toLocaleDateString()}
                      </span>
                      
                      {apiKey.expiresAt && (
                        <span className="flex items-center gap-1">
                          <Clock className="w-4 h-4" />
                          {new Date(apiKey.expiresAt).toLocaleDateString()}
                        </span>
                      )}
                      
                      <span className="flex items-center gap-1">
                        <Hash className="w-4 h-4" />
                        {apiKey.usageCount} {t.usageCount}
                        {apiKey.maxUsage && ` / ${apiKey.maxUsage}`}
                      </span>
                      
                      {apiKey.lastUsedAt && (
                        <span className="flex items-center gap-1">
                          <RefreshCw className="w-4 h-4" />
                          {new Date(apiKey.lastUsedAt).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                    
                    <div className="flex gap-2 mt-2">
                      {apiKey.permissions.map(perm => (
                        <span key={perm} className="px-2 py-0.5 bg-gray-100 text-gray-600 text-xs rounded">
                          {perm}
                        </span>
                      ))}
                    </div>
                  </div>
                  
                  {apiKey.status === 'active' && (
                    <button
                      onClick={() => setShowConfirmRevoke(apiKey.id)}
                      className="p-2 text-red-600 hover:bg-red-50 rounded-lg"
                      title={t.revoke}
                    >
                      <Trash2 className="w-5 h-5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Generate Key Modal */}
      {showGenerate && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg p-6 max-w-lg w-full">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center">
                <Key className="w-5 h-5 text-blue-600" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-gray-900">{t.generateNew}</h3>
                <p className="text-sm text-gray-500">{t.description}</p>
              </div>
            </div>

            <div className="space-y-4">
              {/* Key Name */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  {t.keyName} *
                </label>
                <input
                  type="text"
                  value={generateForm.name}
                  onChange={(e) => setGenerateForm(prev => ({ ...prev, name: e.target.value }))}
                  placeholder={t.enterKeyName}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>

              {/* Expires In */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  {t.expiresIn}
                </label>
                <input
                  type="number"
                  min="1"
                  value={generateForm.expiresInDays}
                  onChange={(e) => setGenerateForm(prev => ({ ...prev, expiresInDays: e.target.value }))}
                  placeholder={t.neverExpires}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>

              {/* Max Usage */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  {t.maxUsage}
                </label>
                <input
                  type="number"
                  min="1"
                  value={generateForm.maxUsage}
                  onChange={(e) => setGenerateForm(prev => ({ ...prev, maxUsage: e.target.value }))}
                  placeholder={t.unlimited}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>

              {/* Permissions */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  {t.permissions}
                </label>
                <div className="space-y-2">
                  {[
                    { value: 'read', label: t.readOnly },
                    { value: 'read,write', label: t.readWrite },
                    { value: 'read,write,admin', label: t.fullAccess }
                  ].map((perm) => (
                    <label key={perm.value} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="permissions"
                        value={perm.value}
                        checked={generateForm.permissions.join(',') === perm.value}
                        onChange={(e) => setGenerateForm(prev => ({ 
                          ...prev, 
                          permissions: e.target.value.split(',')
                        }))}
                        className="w-4 h-4 text-blue-600"
                      />
                      <span className="text-sm text-gray-700">{perm.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex gap-2 mt-6">
              <button
                onClick={() => setShowGenerate(false)}
                className="flex-1 py-2 px-4 bg-gray-200 text-gray-800 rounded-lg hover:bg-gray-300"
              >
                {t.cancel}
              </button>
              <button
                onClick={generateKey}
                disabled={isLoading}
                className="flex-1 py-2 px-4 bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isLoading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    {t.generating}
                  </>
                ) : (
                  <>
                    <Key className="w-4 h-4" />
                    {t.generate}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Show New Key Modal */}
      {showNewKey && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg p-6 max-w-lg w-full">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 bg-green-100 rounded-full flex items-center justify-center">
                <CheckCircle className="w-5 h-5 text-green-600" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-gray-900">{t.yourNewKey}</h3>
              </div>
            </div>

            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-4">
              <div className="flex items-center gap-2 text-yellow-800 font-semibold mb-2">
                <AlertCircle className="w-5 h-5" />
                {t.important}
              </div>
              <p className="text-sm text-yellow-700">{t.saveKeyWarning}</p>
            </div>

            <div className="bg-gray-900 rounded-lg p-4 mb-4">
              <code className="text-green-400 text-sm font-mono break-all">
                {showNewKey.key}
              </code>
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => copyToClipboard(showNewKey.key, 'newkey')}
                className="flex-1 py-2 px-4 bg-gray-200 text-gray-800 rounded-lg hover:bg-gray-300 flex items-center justify-center gap-2"
              >
                {copiedId === 'newkey' ? <CheckCircle className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copiedId === 'newkey' ? t.keyCopied : t.copyKey}
              </button>
              <button
                onClick={() => setShowNewKey(null)}
                className="flex-1 py-2 px-4 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
              >
                {t.iSavedIt}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Revoke Modal */}
      {showConfirmRevoke && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full">
            <div className="flex items-center gap-3 text-red-600 mb-4">
              <AlertCircle className="w-6 h-6" />
              <h3 className="text-lg font-semibold">{t.confirmRevoke}</h3>
            </div>
            <p className="text-sm text-gray-600 mb-4">{t.revokeWarning}</p>
            <div className="flex gap-2">
              <button
                onClick={() => setShowConfirmRevoke(null)}
                className="flex-1 py-2 px-4 bg-gray-200 text-gray-800 rounded-lg hover:bg-gray-300"
              >
                {t.cancel}
              </button>
              <button
                onClick={() => revokeKey(showConfirmRevoke)}
                className="flex-1 py-2 px-4 bg-red-600 text-white rounded-lg hover:bg-red-700"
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
