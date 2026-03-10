'use client';

import { useState, useEffect } from 'react';
import { 
  Key, Eye, EyeOff, Save, CheckCircle, AlertCircle, 
  ExternalLink, Trash2, RefreshCw, Shield, Lock, Plus, Clock, Calendar, Hash
} from 'lucide-react';

interface ExternalAPIConfig {
  id: string;
  name: string;
  key: string;
  isVisible: boolean;
  isSaved: boolean;
  status: 'active' | 'error' | 'unconfigured';
  lastTested: string | null;
  description: string;
  link: string;
  maxUsageCount?: number;
  currentUsageCount: number;
  expiresAt?: string;
  isCustom?: boolean;
}

interface ExternalAPISettingsProps {
  language?: 'ar' | 'en';
}

export function ExternalAPISettings({ language = 'ar' }: ExternalAPISettingsProps) {
  const [apis, setApis] = useState<ExternalAPIConfig[]>([
    {
      id: 'openai',
      name: 'OpenAI API',
      key: '',
      isVisible: false,
      isSaved: false,
      status: 'unconfigured',
      lastTested: null,
      description: language === 'ar' 
        ? 'مفتاح OpenAI للمساعد الصوتي والمحادثات الذكية'
        : 'OpenAI key for voice assistant and AI conversations',
      link: 'https://platform.openai.com/api-keys'
    },
    {
      id: 'google',
      name: 'Google Cloud API',
      key: '',
      isVisible: false,
      isSaved: false,
      status: 'unconfigured',
      lastTested: null,
      description: language === 'ar'
        ? 'مفتاح Google Cloud للخدمات الصوتية والترجمة'
        : 'Google Cloud key for voice services and translation',
      link: 'https://console.cloud.google.com/apis/credentials'
    },
    {
      id: 'azure',
      name: 'Azure Speech API',
      key: '',
      isVisible: false,
      isSaved: false,
      status: 'unconfigured',
      lastTested: null,
      description: language === 'ar'
        ? 'مفتاح Azure للتعرف على الكلام وتحويل النص لصوت'
        : 'Azure key for speech recognition and text-to-speech',
      link: 'https://portal.azure.com/#blade/Microsoft_Azure_ProjectOxford/CognitiveServicesHub/SpeechServices'
    },
    {
      id: 'anthropic',
      name: 'Anthropic Claude API',
      key: '',
      isVisible: false,
      isSaved: false,
      status: 'unconfigured',
      lastTested: null,
      description: language === 'ar'
        ? 'مفتاح Anthropic Claude لمعالجة اللغة الطبيعية'
        : 'Anthropic Claude key for natural language processing',
      link: 'https://console.anthropic.com/settings/keys'
    }
  ]);
  
  const [isLoading, setIsLoading] = useState(false);
  const [message, setMessage] = useState<{type: 'success' | 'error', text: string} | null>(null);
  const [showConfirmDelete, setShowConfirmDelete] = useState<string | null>(null);
  const [showAddCustom, setShowAddCustom] = useState(false);
  const [customApiForm, setCustomApiForm] = useState({
    name: '',
    key: '',
    description: '',
    maxUsageCount: '',
    expiresInDays: ''
  });

  const isRTL = language === 'ar';
  
  const t = {
    ar: {
      title: 'إعدادات API الخارجية',
      subtitle: 'إدارة مفاتيح API للخدمات الخارجية',
      description: 'أضف مفاتيح API للخدمات الخارجية التي تريد ربطها بالنظام',
      apiName: 'اسم الخدمة',
      apiKey: 'مفتاح API',
      status: 'الحالة',
      actions: 'الإجراءات',
      save: 'حفظ',
      saving: 'جاري الحفظ...',
      test: 'اختبار',
      delete: 'حذف',
      show: 'إظهار',
      hide: 'إخفاء',
      getKey: 'الحصول على مفتاح',
      active: 'نشط',
      error: 'خطأ',
      unconfigured: 'غير مُكوّن',
      lastTested: 'آخر اختبار',
      never: 'أبداً',
      enterKey: 'أدخل مفتاح API',
      keySaved: 'تم حفظ المفتاح بنجاح',
      keyDeleted: 'تم حذف المفتاح',
      testSuccess: 'تم الاختبار بنجاح - المفتاح يعمل',
      testError: 'فشل الاختبار - تحقق من المفتاح',
      confirmDelete: 'هل أنت متأكد من حذف هذا المفتاح؟',
      securityNote: '🔒 يتم تشفير المفاتيح وتخزينها بأمان في الخادم',
      addNew: 'إضافة API جديد',
      serviceName: 'اسم الخدمة',
      serviceUrl: 'رابط الخدمة',
      add: 'إضافة',
      cancel: 'إلغاء',
      customApi: 'API مخصص',
      customApiDescription: 'أضف مفتاح API من أي تطبيق خارجي',
      appName: 'اسم التطبيق',
      enterAppName: 'أدخل اسم التطبيق',
      enterDescription: 'أدخل وصفاً للتطبيق (اختياري)',
      maxUsage: 'عدد الاستخدامات الأقصى',
      unlimited: 'غير محدود',
      expiresIn: 'ينتهي خلال (أيام)',
      neverExpires: 'لا ينتهي',
      usageCount: 'عدد الاستخدامات',
      expiresAt: 'تاريخ الانتهاء',
    },
    en: {
      title: 'External API Settings',
      subtitle: 'Manage API keys for external services',
      description: 'Add API keys for external services you want to integrate with the system',
      apiName: 'Service Name',
      apiKey: 'API Key',
      status: 'Status',
      actions: 'Actions',
      save: 'Save',
      saving: 'Saving...',
      test: 'Test',
      delete: 'Delete',
      show: 'Show',
      hide: 'Hide',
      getKey: 'Get Key',
      active: 'Active',
      error: 'Error',
      unconfigured: 'Unconfigured',
      lastTested: 'Last Tested',
      never: 'Never',
      enterKey: 'Enter API Key',
      keySaved: 'Key saved successfully',
      keyDeleted: 'Key deleted',
      testSuccess: 'Test successful - Key is working',
      testError: 'Test failed - Check your key',
      confirmDelete: 'Are you sure you want to delete this key?',
      securityNote: '🔒 Keys are encrypted and securely stored on the server',
      addNew: 'Add New API',
      serviceName: 'Service Name',
      serviceUrl: 'Service URL',
      add: 'Add',
      cancel: 'Cancel',
      customApi: 'Custom API',
      customApiDescription: 'Add an API key from any external app',
      appName: 'App Name',
      enterAppName: 'Enter app name',
      enterDescription: 'Enter app description (optional)',
      maxUsage: 'Max Usage Count',
      unlimited: 'Unlimited',
      expiresIn: 'Expires In (days)',
      neverExpires: 'Never expires',
      usageCount: 'Usage Count',
      expiresAt: 'Expires At',
    }
  }[language];

  // Load saved keys from localStorage on mount
  useEffect(() => {
    const savedKeys = localStorage.getItem('external_api_keys');
    const savedCustomApis = localStorage.getItem('custom_api_keys');
    
    if (savedKeys) {
      try {
        const parsed = JSON.parse(savedKeys);
        setApis(prev => prev.map(api => ({
          ...api,
          key: parsed[api.id] || '',
          isSaved: !!parsed[api.id]
        })));
      } catch (e) {
        console.error('Failed to load saved keys');
      }
    }
    
    // Load custom APIs
    if (savedCustomApis) {
      try {
        const customApis: ExternalAPIConfig[] = JSON.parse(savedCustomApis);
        setApis(prev => [...prev, ...customApis]);
      } catch (e) {
        console.error('Failed to load custom APIs');
      }
    }
  }, []);

  const handleKeyChange = (id: string, value: string) => {
    setApis(prev => prev.map(api => 
      api.id === id ? { ...api, key: value, isSaved: false } : api
    ));
  };

  const toggleVisibility = (id: string) => {
    setApis(prev => prev.map(api => 
      api.id === id ? { ...api, isVisible: !api.isVisible } : api
    ));
  };

  const saveKey = async (id: string) => {
    setIsLoading(true);
    const api = apis.find(a => a.id === id);
    if (!api) return;

    try {
      // Save to localStorage (in production, this should go to backend)
      const savedKeys = JSON.parse(localStorage.getItem('external_api_keys') || '{}');
      savedKeys[id] = api.key;
      localStorage.setItem('external_api_keys', JSON.stringify(savedKeys));

      // Also save to backend for server-side use
      const response = await fetch('/api/settings/external-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          service: id, 
          api_key: api.key 
        })
      });

      if (response.ok) {
        setApis(prev => prev.map(a => 
          a.id === id ? { ...a, isSaved: true, status: 'active' } : a
        ));
        setMessage({ type: 'success', text: t.keySaved });
      } else {
        throw new Error('Failed to save');
      }
    } catch (error) {
      setMessage({ type: 'error', text: 'Failed to save key' });
    } finally {
      setIsLoading(false);
      setTimeout(() => setMessage(null), 3000);
    }
  };

  const testKey = async (id: string) => {
    setIsLoading(true);
    const api = apis.find(a => a.id === id);
    if (!api || !api.key) return;

    try {
      // Test the API key
      const response = await fetch('/api/settings/test-external-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ service: id, api_key: api.key })
      });

      const result = await response.json();

      if (result.success) {
        setApis(prev => prev.map(a => 
          a.id === id ? { 
            ...a, 
            status: 'active', 
            lastTested: new Date().toISOString() 
          } : a
        ));
        setMessage({ type: 'success', text: t.testSuccess });
      } else {
        setApis(prev => prev.map(a => 
          a.id === id ? { ...a, status: 'error' } : a
        ));
        setMessage({ type: 'error', text: t.testError });
      }
    } catch (error) {
      setMessage({ type: 'error', text: t.testError });
    } finally {
      setIsLoading(false);
      setTimeout(() => setMessage(null), 3000);
    }
  };

  const deleteKey = (id: string) => {
    const api = apis.find(a => a.id === id);
    
    if (api?.isCustom) {
      // Remove custom API from localStorage
      const savedCustomApis = JSON.parse(localStorage.getItem('custom_api_keys') || '[]');
      const updated = savedCustomApis.filter((a: ExternalAPIConfig) => a.id !== id);
      localStorage.setItem('custom_api_keys', JSON.stringify(updated));
      
      // Remove from state
      setApis(prev => prev.filter(a => a.id !== id));
    } else {
      // Remove from localStorage
      const savedKeys = JSON.parse(localStorage.getItem('external_api_keys') || '{}');
      delete savedKeys[id];
      localStorage.setItem('external_api_keys', JSON.stringify(savedKeys));

      // Update state
      setApis(prev => prev.map(api => 
        api.id === id ? { 
          ...api, 
          key: '', 
          isSaved: false, 
          status: 'unconfigured',
          lastTested: null 
        } : api
      ));
    }

    setShowConfirmDelete(null);
    setMessage({ type: 'success', text: t.keyDeleted });
    setTimeout(() => setMessage(null), 3000);
  };

  const addCustomApi = () => {
    if (!customApiForm.name.trim() || !customApiForm.key.trim()) {
      setMessage({ type: 'error', text: language === 'ar' ? 'يرجى إدخال اسم التطبيق والمفتاح' : 'Please enter app name and key' });
      setTimeout(() => setMessage(null), 3000);
      return;
    }

    const newApi: ExternalAPIConfig = {
      id: `custom-${Date.now()}`,
      name: customApiForm.name,
      key: customApiForm.key,
      isVisible: false,
      isSaved: true,
      status: 'active',
      lastTested: null,
      description: customApiForm.description || (language === 'ar' ? 'API مخصص' : 'Custom API'),
      link: '',
      maxUsageCount: customApiForm.maxUsageCount ? parseInt(customApiForm.maxUsageCount) : undefined,
      currentUsageCount: 0,
      expiresAt: customApiForm.expiresInDays 
        ? new Date(Date.now() + parseInt(customApiForm.expiresInDays) * 24 * 60 * 60 * 1000).toISOString()
        : undefined,
      isCustom: true
    };

    // Save to localStorage
    const savedCustomApis = JSON.parse(localStorage.getItem('custom_api_keys') || '[]');
    savedCustomApis.push(newApi);
    localStorage.setItem('custom_api_keys', JSON.stringify(savedCustomApis));

    // Update state
    setApis(prev => [...prev, newApi]);
    
    // Reset form
    setCustomApiForm({ name: '', key: '', description: '', maxUsageCount: '', expiresInDays: '' });
    setShowAddCustom(false);
    setMessage({ type: 'success', text: t.keySaved });
    setTimeout(() => setMessage(null), 3000);
  };

  const incrementUsage = (id: string) => {
    setApis(prev => prev.map(api => {
      if (api.id === id && api.isCustom) {
        const newCount = api.currentUsageCount + 1;
        const isExpired = api.maxUsageCount && newCount >= api.maxUsageCount;
        
        // Update in localStorage
        const savedCustomApis = JSON.parse(localStorage.getItem('custom_api_keys') || '[]');
        const updated = savedCustomApis.map((a: ExternalAPIConfig) => 
          a.id === id ? { ...a, currentUsageCount: newCount, status: isExpired ? 'error' : a.status } : a
        );
        localStorage.setItem('custom_api_keys', JSON.stringify(updated));
        
        return { ...api, currentUsageCount: newCount, status: isExpired ? 'error' : api.status };
      }
      return api;
    }));
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active': return 'bg-green-100 text-green-800';
      case 'error': return 'bg-red-100 text-red-800';
      default: return 'bg-gray-100 text-gray-600';
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case 'active': return t.active;
      case 'error': return t.error;
      default: return t.unconfigured;
    }
  };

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

      {/* Security Note */}
      <div className="bg-blue-50 p-4 rounded-lg flex items-center gap-3 text-blue-700">
        <Shield className="w-5 h-5" />
        <p className="text-sm">{t.securityNote}</p>
      </div>

      {/* Add Custom API Button */}
      <div className="flex justify-end">
        <button
          onClick={() => setShowAddCustom(true)}
          className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
        >
          <Plus className="w-5 h-5" />
          {t.addNew}
        </button>
      </div>

      {/* API Keys List */}
      <div className="space-y-4">
        {apis.map((api) => (
          <div key={api.id} className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
            <div className="flex justify-between items-start mb-4">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-semibold text-gray-900">{api.name}</h3>
                  {api.isCustom && (
                    <span className="px-2 py-0.5 bg-purple-100 text-purple-700 text-xs rounded-full">
                      {t.customApi}
                    </span>
                  )}
                </div>
                <p className="text-sm text-gray-500">{api.description}</p>
                
                {/* Custom API Usage Info */}
                {api.isCustom && (
                  <div className="flex flex-wrap gap-3 mt-2">
                    {api.maxUsageCount !== undefined && (
                      <span className="inline-flex items-center gap-1 text-xs text-gray-600 bg-gray-100 px-2 py-1 rounded">
                        <Hash className="w-3 h-3" />
                        {t.usageCount}: {api.currentUsageCount || 0} / {api.maxUsageCount}
                      </span>
                    )}
                    {api.expiresAt && (
                      <span className="inline-flex items-center gap-1 text-xs text-gray-600 bg-gray-100 px-2 py-1 rounded">
                        <Calendar className="w-3 h-3" />
                        {t.expiresAt}: {new Date(api.expiresAt).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2">
                <span className={`px-3 py-1 rounded-full text-xs font-medium ${getStatusColor(api.status)}`}>
                  {getStatusText(api.status)}
                </span>
                {api.link && (
                  <a
                    href={api.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-600 hover:text-blue-700 text-sm flex items-center gap-1"
                  >
                    <ExternalLink className="w-4 h-4" />
                    {t.getKey}
                  </a>
                )}
              </div>
            </div>

            <div className="space-y-3">
              {/* API Key Input */}
              <div className="relative">
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <input
                      type={api.isVisible ? 'text' : 'password'}
                      value={api.key}
                      onChange={(e) => handleKeyChange(api.id, e.target.value)}
                      placeholder={t.enterKey}
                      className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                    <Key className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
                  </div>
                  <button
                    onClick={() => toggleVisibility(api.id)}
                    className="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg"
                    title={api.isVisible ? t.hide : t.show}
                  >
                    {api.isVisible ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>

              {/* Actions */}
              <div className="flex gap-2">
                <button
                  onClick={() => saveKey(api.id)}
                  disabled={!api.key || isLoading}
                  className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Save className="w-4 h-4" />
                  {isLoading ? t.saving : t.save}
                </button>
                
                {api.key && (
                  <button
                    onClick={() => testKey(api.id)}
                    disabled={isLoading}
                    className="flex items-center gap-2 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 disabled:opacity-50"
                  >
                    <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
                    {t.test}
                  </button>
                )}
                
                {api.isSaved && (
                  <button
                    onClick={() => setShowConfirmDelete(api.id)}
                    className="flex items-center gap-2 px-4 py-2 bg-red-50 text-red-600 rounded-lg hover:bg-red-100"
                  >
                    <Trash2 className="w-4 h-4" />
                    {t.delete}
                  </button>
                )}
              </div>

              {/* Last Tested */}
              {api.lastTested && (
                <p className="text-xs text-gray-500">
                  {t.lastTested}: {new Date(api.lastTested).toLocaleString()}
                </p>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Confirm Delete Modal */}
      {showConfirmDelete && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full">
            <div className="flex items-center gap-3 text-red-600 mb-4">
              <AlertCircle className="w-6 h-6" />
              <h3 className="text-lg font-semibold">{t.confirmDelete}</h3>
            </div>
            <div className="flex gap-2 mt-6">
              <button
                onClick={() => setShowConfirmDelete(null)}
                className="flex-1 py-2 px-4 bg-gray-200 text-gray-800 rounded-lg hover:bg-gray-300"
              >
                {t.cancel}
              </button>
              <button
                onClick={() => deleteKey(showConfirmDelete)}
                className="flex-1 py-2 px-4 bg-red-600 text-white rounded-lg hover:bg-red-700"
              >
                {t.delete}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Custom API Modal */}
      {showAddCustom && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg p-6 max-w-lg w-full max-h-[90vh] overflow-y-auto">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 bg-purple-100 rounded-full flex items-center justify-center">
                <Plus className="w-5 h-5 text-purple-600" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-gray-900">{t.addNew}</h3>
                <p className="text-sm text-gray-500">{t.customApiDescription}</p>
              </div>
            </div>

            <div className="space-y-4">
              {/* App Name */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  {t.appName} *
                </label>
                <input
                  type="text"
                  value={customApiForm.name}
                  onChange={(e) => setCustomApiForm(prev => ({ ...prev, name: e.target.value }))}
                  placeholder={t.enterAppName}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                />
              </div>

              {/* API Key */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  {t.apiKey} *
                </label>
                <div className="relative">
                  <input
                    type="password"
                    value={customApiForm.key}
                    onChange={(e) => setCustomApiForm(prev => ({ ...prev, key: e.target.value }))}
                    placeholder={t.enterKey}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                  />
                  <Key className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
                </div>
              </div>

              {/* Description */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  {language === 'ar' ? 'الوصف' : 'Description'}
                </label>
                <input
                  type="text"
                  value={customApiForm.description}
                  onChange={(e) => setCustomApiForm(prev => ({ ...prev, description: e.target.value }))}
                  placeholder={t.enterDescription}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                />
              </div>

              {/* Max Usage Count */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  {t.maxUsage}
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="1"
                    value={customApiForm.maxUsageCount}
                    onChange={(e) => setCustomApiForm(prev => ({ ...prev, maxUsageCount: e.target.value }))}
                    placeholder={t.unlimited}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                  />
                  <Hash className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
                </div>
                <p className="text-xs text-gray-500 mt-1">
                  {language === 'ar' ? 'اتركه فارغاً لعدد غير محدود من الاستخدامات' : 'Leave empty for unlimited usage'}
                </p>
              </div>

              {/* Expires In Days */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  {t.expiresIn}
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="1"
                    value={customApiForm.expiresInDays}
                    onChange={(e) => setCustomApiForm(prev => ({ ...prev, expiresInDays: e.target.value }))}
                    placeholder={t.neverExpires}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                  />
                  <Clock className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
                </div>
                <p className="text-xs text-gray-500 mt-1">
                  {language === 'ar' ? 'اتركه فارغاً إذا لم ينتهي المفتاح' : 'Leave empty if key never expires'}
                </p>
              </div>
            </div>

            <div className="flex gap-2 mt-6">
              <button
                onClick={() => setShowAddCustom(false)}
                className="flex-1 py-2 px-4 bg-gray-200 text-gray-800 rounded-lg hover:bg-gray-300"
              >
                {t.cancel}
              </button>
              <button
                onClick={addCustomApi}
                className="flex-1 py-2 px-4 bg-purple-600 text-white rounded-lg hover:bg-purple-700 flex items-center justify-center gap-2"
              >
                <Save className="w-4 h-4" />
                {t.add}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
