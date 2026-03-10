'use client';

import { useState } from 'react';
import { FlaskConical, AlertTriangle, TrendingUp, TrendingDown, Minus, Download } from 'lucide-react';

interface LabResult {
  test_name: string;
  test_name_ar: string;
  value: string;
  unit: string;
  reference_range: string;
  priority: 'critical' | 'abnormal' | 'normal';
  explanation: string;
  flag: string;
}

export function LabSummaryViewer() {
  const [patientId, setPatientId] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [summary, setSummary] = useState<any>(null);

  const handleAnalyze = async () => {
    setIsAnalyzing(true);
    
    // Simulate API call
    setTimeout(() => {
      setSummary({
        summary: '⚠️ 2 نتيجة حرجة تتطلب اهتماماً فورياً | 📋 3 نتائج غير طبيعية',
        prioritized_results: {
          critical: [
            { test_name: 'Troponin I', test_name_ar: 'تروبونين', value: '2.5', unit: 'ng/mL', reference_range: '<0.04', priority: 'critical', explanation: 'قيمة حرجة - تتطلب تدخلاً فورياً', flag: '↑' },
            { test_name: 'Potassium', test_name_ar: 'البوتاسيوم', value: '6.8', unit: 'mEq/L', reference_range: '3.5-5.0', priority: 'critical', explanation: 'قيمة حرجة - تتطلب تدخلاً فورياً', flag: '↑' }
          ],
          abnormal: [
            { test_name: 'WBC', test_name_ar: 'خلايا الدم البيضاء', value: '12,500', unit: '/μL', reference_range: '4,000-11,000', priority: 'abnormal', explanation: 'القيمة مرتفعة عن المعدل الطبيعي', flag: '↑' },
            { test_name: 'Creatinine', test_name_ar: 'الكرياتينين', value: '1.8', unit: 'mg/dL', reference_range: '0.7-1.3', priority: 'abnormal', explanation: 'القيمة مرتفعة عن المعدل الطبيعي', flag: '↑' },
            { test_name: 'Glucose', test_name_ar: 'السكر', value: '180', unit: 'mg/dL', reference_range: '70-140', priority: 'abnormal', explanation: 'القيمة مرتفعة عن المعدل الطبيعي', flag: '↑' }
          ],
          normal: [
            { test_name: 'Hemoglobin', test_name_ar: 'الهيموجلوبين', value: '13.5', unit: 'g/dL', reference_range: '12-16', priority: 'normal', explanation: 'ضمن المعدل الطبيعي', flag: '' },
            { test_name: 'Platelets', test_name_ar: 'الصفائح الدموية', value: '250,000', unit: '/μL', reference_range: '150,000-400,000', priority: 'normal', explanation: 'ضمن المعدل الطبيعي', flag: '' }
          ]
        },
        trends: {
          'Creatinine': { trend: 'worsening', change_percent: 20, previous_value: 1.5, current_value: 1.8 }
        },
        suggested_actions: [
          'طلب تخطيط القلب فوراً + استشارة قلبية',
          'فحص تخطيط القلب + مراجعة الأدوية المسببة لارتفاع البوتاسيوم',
          'مراجعة شاملة للحالة السريرية'
        ],
        statistics: { total_tests: 7, critical_count: 2, abnormal_count: 3, normal_count: 2 }
      });
      setIsAnalyzing(false);
    }, 1500);
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'critical': return 'bg-red-50 border-red-200 text-red-800';
      case 'abnormal': return 'bg-yellow-50 border-yellow-200 text-yellow-800';
      default: return 'bg-green-50 border-green-200 text-green-800';
    }
  };

  const getPriorityBadge = (priority: string) => {
    switch (priority) {
      case 'critical': return <span className="badge-critical">حرج</span>;
      case 'abnormal': return <span className="badge-abnormal">غير طبيعي</span>;
      default: return <span className="badge-normal">طبيعي</span>;
    }
  };

  const getTrendIcon = (trend: string) => {
    switch (trend) {
      case 'improving': return <TrendingDown className="w-4 h-4 text-green-600" />;
      case 'worsening': return <TrendingUp className="w-4 h-4 text-red-600" />;
      default: return <Minus className="w-4 h-4 text-gray-400" />;
    }
  };

  return (
    <div className="space-y-6">
      {/* Patient Selection */}
      <div className="card">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">
          عرض التحاليل المخبرية
          <span className="block text-sm font-normal text-gray-500">View Lab Results</span>
        </h2>
        
        <div className="flex gap-4">
          <input
            type="text"
            value={patientId}
            onChange={(e) => setPatientId(e.target.value)}
            placeholder="رقم الملف الطبي (MRN)"
            className="input-field flex-1"
            dir="rtl"
          />
          <button
            onClick={handleAnalyze}
            disabled={isAnalyzing || !patientId}
            className="btn-primary flex items-center gap-2 disabled:opacity-50"
          >
            <FlaskConical className="w-4 h-4" />
            {isAnalyzing ? 'جاري التحليل...' : 'تحليل النتائج'}
          </button>
        </div>
      </div>

      {/* Summary */}
      {summary && (
        <>
          {/* Overview Card */}
          <div className="card bg-gradient-to-r from-blue-50 to-cyan-50">
            <h3 className="text-lg font-semibold text-gray-900 mb-2">ملخص النتائج</h3>
            <p className="text-gray-700">{summary.summary}</p>
            
            <div className="grid grid-cols-4 gap-4 mt-4">
              <div className="bg-white p-3 rounded-lg text-center">
                <div className="text-2xl font-bold text-gray-900">{summary.statistics.total_tests}</div>
                <div className="text-xs text-gray-500">إجمالي التحاليل</div>
              </div>
              <div className="bg-red-100 p-3 rounded-lg text-center">
                <div className="text-2xl font-bold text-red-700">{summary.statistics.critical_count}</div>
                <div className="text-xs text-red-600">حرجة</div>
              </div>
              <div className="bg-yellow-100 p-3 rounded-lg text-center">
                <div className="text-2xl font-bold text-yellow-700">{summary.statistics.abnormal_count}</div>
                <div className="text-xs text-yellow-600">غير طبيعية</div>
              </div>
              <div className="bg-green-100 p-3 rounded-lg text-center">
                <div className="text-2xl font-bold text-green-700">{summary.statistics.normal_count}</div>
                <div className="text-xs text-green-600">طبيعية</div>
              </div>
            </div>
          </div>

          {/* Critical Results */}
          {summary.prioritized_results.critical.length > 0 && (
            <div className="card border-red-200">
              <div className="flex items-center gap-2 mb-4">
                <AlertTriangle className="w-5 h-5 text-red-600" />
                <h3 className="text-lg font-semibold text-red-800">نتائج حرجة - تتطلب تدخلاً فورياً</h3>
              </div>
              
              <div className="space-y-3">
                {summary.prioritized_results.critical.map((result: LabResult, idx: number) => (
                  <div key={idx} className="p-4 bg-red-50 border border-red-200 rounded-lg">
                    <div className="flex justify-between items-start">
                      <div>
                        <div className="font-medium text-red-900">{result.test_name_ar}</div>
                        <div className="text-sm text-red-700">{result.test_name}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-2xl font-bold text-red-700">
                          {result.value} {result.flag}
                        </div>
                        <div className="text-xs text-red-600">{result.unit}</div>
                      </div>
                    </div>
                    <div className="mt-2 text-sm text-red-700">
                      المعدل الطبيعي: {result.reference_range}
                    </div>
                    <div className="mt-1 text-sm font-medium text-red-800">
                      {result.explanation}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* All Results Table */}
          <div className="card">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold text-gray-900">جميع النتائج</h3>
              <button className="btn-secondary flex items-center gap-2 text-sm">
                <Download className="w-4 h-4" />
                تصدير PDF
              </button>
            </div>
            
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-3 text-right text-sm font-medium text-gray-700">الفحص</th>
                    <th className="px-4 py-3 text-right text-sm font-medium text-gray-700">النتيجة</th>
                    <th className="px-4 py-3 text-right text-sm font-medium text-gray-700">المعدل الطبيعي</th>
                    <th className="px-4 py-3 text-right text-sm font-medium text-gray-700">الحالة</th>
                    <th className="px-4 py-3 text-right text-sm font-medium text-gray-700">الاتجاه</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {[...summary.prioritized_results.critical, ...summary.prioritized_results.abnormal, ...summary.prioritized_results.normal].map((result: LabResult, idx: number) => (
                    <tr key={idx} className={getPriorityColor(result.priority)}>
                      <td className="px-4 py-3">
                        <div className="font-medium">{result.test_name_ar}</div>
                        <div className="text-xs opacity-75">{result.test_name}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-bold">{result.value}</span>
                        <span className="text-xs mr-1">{result.unit}</span>
                      </td>
                      <td className="px-4 py-3 text-sm">{result.reference_range}</td>
                      <td className="px-4 py-3">{getPriorityBadge(result.priority)}</td>
                      <td className="px-4 py-3">
                        {summary.trends[result.test_name] && getTrendIcon(summary.trends[result.test_name].trend)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Suggested Actions */}
          <div className="card bg-blue-50 border-blue-200">
            <h3 className="text-lg font-semibold text-blue-900 mb-3">الإجراءات المقترحة</h3>
            <ul className="space-y-2">
              {summary.suggested_actions.map((action: string, idx: number) => (
                <li key={idx} className="flex items-start gap-2 text-blue-800">
                  <span className="font-bold">{idx + 1}.</span>
                  <span>{action}</span>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
