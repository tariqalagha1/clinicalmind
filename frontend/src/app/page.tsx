'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Settings, User, LogOut, Bell, Shield, Moon, Globe, Key, Plug, Code } from 'lucide-react';
import { SoapNoteGenerator } from '@/components/soap-note';
import { LabSummaryViewer } from '@/components/lab-summary';
import { HandoverGenerator } from '@/components/handover';
import { APIKeyManager } from '@/components/api-key-manager';
import { ExternalAPISettings } from '@/components/external-api-settings';
import { MyAppAPIKeys } from '@/components/my-app-api-keys';

export default function Dashboard() {
  const [activeTab, setActiveTab] = useState<'notes' | 'labs' | 'handover'>('notes');
  const [showSettings, setShowSettings] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [showKeyManager, setShowKeyManager] = useState(false);
  const [showExternalAPI, setShowExternalAPI] = useState(false);
  const [showMyAppKeys, setShowMyAppKeys] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [userName, setUserName] = useState('د. أحمد السعود');
  const [selectedLanguage, setSelectedLanguage] = useState<'ar' | 'en'>('ar');
  const [isAdmin, setIsAdmin] = useState(false);
  const router = useRouter();

  // Check authentication and load settings on mount
  useEffect(() => {
    const token = localStorage.getItem('auth_token');
    if (!token) {
      router.push('/login');
    } else {
      setIsAuthenticated(true);
      const storedName = localStorage.getItem('user_name');
      if (storedName) setUserName(storedName);
      
      // Load saved language preference
      const savedLang = localStorage.getItem('language') as 'ar' | 'en' | null;
      if (savedLang) setSelectedLanguage(savedLang);
      
      // Check if user is admin
      const userRole = localStorage.getItem('user_role');
      setIsAdmin(userRole === 'admin');
    }
  }, [router]);

  // Show loading while checking auth
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-gray-600">جاري التحميل... / Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-blue-600 rounded-lg flex items-center justify-center">
                <span className="text-white font-bold text-xl">C</span>
              </div>
              <div>
                <h1 className="text-xl font-bold text-gray-900">ClinicalMind AI</h1>
                <p className="text-xs text-gray-500">منصة الأطباء والتمريض الذكية</p>
              </div>
            </div>
            
            <div className="flex items-center gap-3">
              {/* Settings Button */}
              <button
                onClick={() => setShowSettings(!showSettings)}
                className="p-2 rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-700 transition-colors"
                title="الإعدادات / Settings"
              >
                <Settings className="w-5 h-5" />
              </button>

              {/* Notification Bell */}
              <button
                className="p-2 rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-700 transition-colors relative"
                title="الإشعارات / Notifications"
              >
                <Bell className="w-5 h-5" />
                <span className="absolute top-1 right-1 w-2 h-2 bg-red-500 rounded-full"></span>
              </button>
              
              {/* User Profile */}
              <div className="relative">
                <button
                  onClick={() => setShowProfile(!showProfile)}
                  className="flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-gray-100 transition-colors"
                >
                  <span className="text-sm text-gray-600">{userName}</span>
                  <div className="w-8 h-8 bg-blue-100 rounded-full flex items-center justify-center">
                    <span className="text-blue-700 font-medium">أ</span>
                  </div>
                </button>

                {/* Profile Dropdown */}
                {showProfile && (
                  <div className="absolute left-0 top-full mt-2 w-48 bg-white rounded-lg shadow-lg border border-gray-200 py-2 z-50">
                    <div className="px-4 py-2 border-b border-gray-100">
                      <p className="text-sm font-medium text-gray-900">{userName}</p>
                      <p className="text-xs text-gray-500">طبيب استشاري</p>
                    </div>
                    <button className="w-full px-4 py-2 text-right text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2">
                      <User className="w-4 h-4" />
                      الملف الشخصي
                    </button>
                    <button className="w-full px-4 py-2 text-right text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2">
                      <Shield className="w-4 h-4" />
                      الأمان
                    </button>
                    <div className="border-t border-gray-100 mt-2 pt-2">
                      <button 
                        onClick={() => {
                          if (confirm('هل أنت متأكد من تسجيل الخروج؟ / Are you sure you want to sign out?')) {
                            // Clear all stored auth data
                            localStorage.removeItem('auth_token');
                            localStorage.removeItem('user_name');
                            localStorage.removeItem('user_role');
                            sessionStorage.removeItem('auth_token');
                            // Show logout message
                            alert('تم تسجيل الخروج بنجاح / Signed out successfully');
                            // Redirect to login page
                            router.push('/login');
                          }
                        }}
                        className="w-full px-4 py-2 text-right text-sm text-red-600 hover:bg-red-50 flex items-center gap-2"
                      >
                        <LogOut className="w-4 h-4" />
                        تسجيل الخروج
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* External API Settings Modal */}
      {showExternalAPI && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-3xl max-h-[90vh] overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
              <h2 className="text-xl font-semibold text-gray-900">
                ربط API خارجية / External API Settings
              </h2>
              <button
                onClick={() => setShowExternalAPI(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                ✕
              </button>
            </div>
            <div className="p-6 overflow-y-auto max-h-[calc(90vh-80px)]">
              <ExternalAPISettings language={selectedLanguage} />
            </div>
          </div>
        </div>
      )}

      {/* My App API Keys Modal */}
      {showMyAppKeys && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-4xl max-h-[90vh] overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
              <h2 className="text-xl font-semibold text-gray-900">
                مفاتيح API الخاصة بتطبيقي / My App API Keys
              </h2>
              <button
                onClick={() => setShowMyAppKeys(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                ✕
              </button>
            </div>
            <div className="p-6 overflow-y-auto max-h-[calc(90vh-80px)]">
              <MyAppAPIKeys language={selectedLanguage} />
            </div>
          </div>
        </div>
      )}

      {/* API Key Manager Modal */}
      {showKeyManager && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-5xl max-h-[90vh] overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
              <h2 className="text-xl font-semibold text-gray-900">
                إدارة مفاتيح API / API Key Management
              </h2>
              <button
                onClick={() => setShowKeyManager(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                ✕
              </button>
            </div>
            <div className="p-6 overflow-y-auto max-h-[calc(90vh-80px)]">
              <APIKeyManager
                tenantId="test-hospital"
                adminSecret="cm-admin-2026-KSA-7x9mQ2nR4vL8wP1j"
                language={selectedLanguage}
              />
            </div>
          </div>
        </div>
      )}

      {/* Settings Panel */}
      {showSettings && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 bg-black bg-opacity-50">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md mx-4">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
              <h2 className="text-lg font-semibold text-gray-900">الإعدادات / Settings</h2>
              <button
                onClick={() => setShowSettings(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                ✕
              </button>
            </div>
            <div className="p-6 space-y-4">
              {/* Language Setting */}
              <div className="flex items-center justify-between py-2">
                <div className="flex items-center gap-3">
                  <Globe className="w-5 h-5 text-gray-500" />
                  <div>
                    <p className="text-sm font-medium text-gray-900">اللغة / Language</p>
                    <p className="text-xs text-gray-500">اختر لغة التطبيق</p>
                  </div>
                </div>
                <select 
                  value={selectedLanguage}
                  onChange={(e) => {
                    const lang = e.target.value as 'ar' | 'en';
                    setSelectedLanguage(lang);
                    localStorage.setItem('language', lang);
                    // Update document direction
                    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
                    document.documentElement.lang = lang;
                  }}
                  className="text-sm border border-gray-300 rounded-lg px-3 py-1.5"
                >
                  <option value="ar">العربية</option>
                  <option value="en">English</option>
                </select>
              </div>

              {/* Dark Mode */}
              <div className="flex items-center justify-between py-2">
                <div className="flex items-center gap-3">
                  <Moon className="w-5 h-5 text-gray-500" />
                  <div>
                    <p className="text-sm font-medium text-gray-900">الوضع الداكن / Dark Mode</p>
                    <p className="text-xs text-gray-500">تفعيل الوضع الداكن</p>
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input type="checkbox" className="sr-only peer" />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                </label>
              </div>

              {/* Notifications */}
              <div className="flex items-center justify-between py-2">
                <div className="flex items-center gap-3">
                  <Bell className="w-5 h-5 text-gray-500" />
                  <div>
                    <p className="text-sm font-medium text-gray-900">الإشعارات / Notifications</p>
                    <p className="text-xs text-gray-500">تفعيل إشعارات التطبيق</p>
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input type="checkbox" checked className="sr-only peer" />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                </label>
              </div>

              {/* HITL Mode */}
              <div className="flex items-center justify-between py-2">
                <div className="flex items-center gap-3">
                  <Shield className="w-5 h-5 text-gray-500" />
                  <div>
                    <p className="text-sm font-medium text-gray-900">الموافقة اليدوية / HITL</p>
                    <p className="text-xs text-gray-500">الموافقة على الملاحظات قبل الحفظ</p>
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input type="checkbox" checked className="sr-only peer" />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                </label>
              </div>

              {/* My App API Keys */}
              <div className="border-t border-gray-200 pt-4 mt-4">
                <button
                  onClick={() => {
                    setShowSettings(false);
                    setShowMyAppKeys(true);
                  }}
                  className="w-full flex items-center justify-between py-2 px-4 bg-indigo-50 text-indigo-700 rounded-lg hover:bg-indigo-100 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <Code className="w-5 h-5" />
                    <div className="text-left">
                      <p className="text-sm font-medium">مفاتيح API الخاصة بتطبيقي / My App API Keys</p>
                      <p className="text-xs opacity-80">Generate keys for developers to connect to your app</p>
                    </div>
                  </div>
                  <span>→</span>
                </button>
              </div>

              {/* External API Settings */}
              <div className="border-t border-gray-200 pt-4 mt-4">
                <button
                  onClick={() => {
                    setShowSettings(false);
                    setShowExternalAPI(true);
                  }}
                  className="w-full flex items-center justify-between py-2 px-4 bg-purple-50 text-purple-700 rounded-lg hover:bg-purple-100 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <Plug className="w-5 h-5" />
                    <div className="text-left">
                      <p className="text-sm font-medium">ربط API خارجية / External API Settings</p>
                      <p className="text-xs opacity-80">OpenAI, Google, Azure, etc.</p>
                    </div>
                  </div>
                  <span>→</span>
                </button>
              </div>

              {/* API Key Management (Admin Only) */}
              {isAdmin && (
                <div className="border-t border-gray-200 pt-4 mt-4">
                  <button
                    onClick={() => {
                      setShowSettings(false);
                      setShowKeyManager(true);
                    }}
                    className="w-full flex items-center justify-between py-2 px-4 bg-blue-50 text-blue-700 rounded-lg hover:bg-blue-100 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <Key className="w-5 h-5" />
                      <div className="text-left">
                        <p className="text-sm font-medium">إدارة مفاتيح API / API Key Management</p>
                        <p className="text-xs opacity-80">إنشاء وإدارة مفاتيح العملاء</p>
                      </div>
                    </div>
                    <span>→</span>
                  </button>
                </div>
              )}
            </div>
            <div className="px-6 py-4 border-t border-gray-200 bg-gray-50 rounded-b-lg">
              <button
                onClick={() => setShowSettings(false)}
                className="w-full py-2 px-4 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
              >
                حفظ الإعدادات / Save Settings
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="flex gap-2 mb-6">
          <button
            onClick={() => setActiveTab('notes')}
            className={`px-6 py-3 rounded-lg font-medium transition-colors ${
              activeTab === 'notes'
                ? 'bg-blue-600 text-white'
                : 'bg-white text-gray-700 hover:bg-gray-50'
            }`}
          >
            <span className="block text-right">الملاحظات السريرية</span>
            <span className="block text-xs opacity-80">Clinical Notes</span>
          </button>
          
          <button
            onClick={() => setActiveTab('labs')}
            className={`px-6 py-3 rounded-lg font-medium transition-colors ${
              activeTab === 'labs'
                ? 'bg-blue-600 text-white'
                : 'bg-white text-gray-700 hover:bg-gray-50'
            }`}
          >
            <span className="block text-right">التحاليل المخبرية</span>
            <span className="block text-xs opacity-80">Lab Results</span>
          </button>
          
          <button
            onClick={() => setActiveTab('handover')}
            className={`px-6 py-3 rounded-lg font-medium transition-colors ${
              activeTab === 'handover'
                ? 'bg-blue-600 text-white'
                : 'bg-white text-gray-700 hover:bg-gray-50'
            }`}
          >
            <span className="block text-right">تسليم الورديات</span>
            <span className="block text-xs opacity-80">Shift Handover</span>
          </button>
        </div>

        {/* Content */}
        <div className="space-y-6">
          {activeTab === 'notes' && <SoapNoteGenerator language={selectedLanguage} />}
          {activeTab === 'labs' && <LabSummaryViewer />}
          {activeTab === 'handover' && <HandoverGenerator />}
        </div>
      </div>
    </div>
  );
}
