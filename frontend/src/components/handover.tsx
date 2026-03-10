'use client';

import { useState } from 'react';
import { ClipboardList, Users, Clock, CheckCircle, AlertCircle, FileText } from 'lucide-react';

interface PatientHandover {
  patient_name: string;
  mrn: string;
  bed_number: string;
  diagnosis: string;
  is_critical: boolean;
  situation: string;
  background: string;
  assessment: string;
  recommendation: string;
  pending_medications: Array<{ name: string; time: string }>;
  open_orders: Array<{ type: string; description: string }>;
  deterioration_flags: string[];
}

export function HandoverGenerator() {
  const [ward, setWard] = useState('');
  const [shift, setShift] = useState('morning');
  const [isGenerating, setIsGenerating] = useState(false);
  const [handover, setHandover] = useState<any>(null);
  const [showApproval, setShowApproval] = useState(false);

  const handleGenerate = async () => {
    setIsGenerating(true);
    
    // Simulate API call
    setTimeout(() => {
      setHandover({
        ward: 'العناية المركزة',
        shift: 'صباحية',
        summary: 'تقرير تسليم وردية صباحية للقسم العناية المركزة. إجمالي المرضى: 8. ⚠️ 2 مرضى في حالة حرجة. 📋 5 أدوية معلقة.',
        critical_patients: [
          {
            patient_name: 'محمد العلي',
            mrn: 'MRN001',
            bed_number: 'ICU-01',
            diagnosis: 'فشل تنفسي حاد',
            is_critical: true,
            situation: 'المريض في السرير ICU-01، التشخيص: فشل تنفسي حاد. يشكو من ضيق تنفس متزايد.',
            background: 'تاريخ الدخول: 2026-03-05 | حساسية: بنسلين',
            assessment: 'العلامات الحيوية غير مستقرة - يحتاج مراقبة دقيقة',
            recommendation: 'مراقبة مستمرة - فحص العلامات الحيوية كل ساعة | إعطاء الأدوية المعلقة: مدرات البول',
            pending_medications: [{ name: 'Furosemide 40mg', time: '10:00' }],
            open_orders: [{ type: 'فحص', description: 'أشعة صدر' }],
            deterioration_flags: ['ضيق تنفس']
          }
        ],
        patient_handovers: [
          {
            patient_name: 'فاطمة أحمد',
            mrn: 'MRN002',
            bed_number: 'ICU-02',
            diagnosis: 'جلطة دماغية',
            is_critical: false,
            situation: 'المريضة في السرير ICU-02، التشخيص: جلطة دماغية. الحالة مستقرة.',
            background: 'تاريخ الدخول: 2026-03-06 | لا يوجد حساسية',
            assessment: 'الحالة العامة مقبولة',
            recommendation: 'متابعة الرعاية الروتينية | إعطاء الأدوية المعلقة: أسبرين',
            pending_medications: [{ name: 'Aspirin 100mg', time: '08:00' }],
            open_orders: [],
            deterioration_flags: []
          },
          {
            patient_name: 'خالد عمر',
            mrn: 'MRN003',
            bed_number: 'ICU-03',
            diagnosis: 'ذبحة صدرية',
            is_critical: true,
            situation: 'المريض في السرير ICU-03، التشخيص: ذبحة صدرية. ألم صدري متكرر.',
            background: 'تاريخ الدخول: 2026-03-07 | حساسية: مضادات التخثر',
            assessment: 'الألم يحتاج تقييماً إضافياً',
            recommendation: 'مراجعة فورية لـ تروبونين | إعطاء الأدوية: نيتروجليسرين',
            pending_medications: [
              { name: 'Nitroglycerin', time: 'PRN' },
              { name: 'Metoprolol 50mg', time: '08:00' }
            ],
            open_orders: [{ type: 'استشارة', description: 'استشارة قلبية' }],
            deterioration_flags: ['ألم صدري']
          }
        ],
        statistics: {
          total_patients: 8,
          critical_count: 2,
          pending_medications: 5,
          open_orders: 3
        }
      });
      setShowApproval(true);
      setIsGenerating(false);
    }, 2000);
  };

  const handleApprove = () => {
    alert('تم اعتماد تقرير التسليم ومشاركته مع الوردية القادمة');
    setShowApproval(false);
  };

  return (
    <div className="space-y-6">
      {/* Input Section */}
      <div className="card">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">
          توليد تقرير تسليم الوردية
          <span className="block text-sm font-normal text-gray-500">Generate Shift Handover Report</span>
        </h2>
        
        <div className="grid grid-cols-2 gap-4 mb-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">القسم / Ward</label>
            <select
              value={ward}
              onChange={(e) => setWard(e.target.value)}
              className="input-field"
            >
              <option value="">اختر القسم</option>
              <option value="icu">العناية المركزة (ICU)</option>
              <option value="general">القسم العام</option>
              <option value="emergency">الطوارئ</option>
            </select>
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">الوردية / Shift</label>
            <select
              value={shift}
              onChange={(e) => setShift(e.target.value)}
              className="input-field"
            >
              <option value="morning">صباحية (Morning)</option>
              <option value="evening">مسائية (Evening)</option>
              <option value="night">ليلية (Night)</option>
            </select>
          </div>
        </div>

        <button
          onClick={handleGenerate}
          disabled={isGenerating || !ward}
          className="btn-primary flex items-center gap-2 disabled:opacity-50"
        >
          <ClipboardList className="w-4 h-4" />
          {isGenerating ? 'جاري التوليد...' : 'توليد التقرير'}
        </button>
      </div>

      {/* Handover Report */}
      {handover && (
        <div className="card border-2 border-blue-200">
          {/* Header */}
          <div className="flex justify-between items-start mb-6 pb-4 border-b border-gray-200">
            <div>
              <h3 className="text-xl font-bold text-gray-900">تقرير تسليم الوردية</h3>
              <p className="text-gray-600">{handover.ward} - وردية {handover.shift}</p>
            </div>
            <div className="text-left">
              <div className="text-sm text-gray-500">التاريخ</div>
              <div className="font-medium">{new Date().toLocaleDateString('ar-SA')}</div>
            </div>
          </div>

          {/* Summary */}
          <div className="bg-blue-50 p-4 rounded-lg mb-6">
            <p className="text-gray-700">{handover.summary}</p>
            
            <div className="grid grid-cols-4 gap-4 mt-4">
              <div className="bg-white p-3 rounded-lg text-center">
                <Users className="w-5 h-5 mx-auto mb-1 text-gray-600" />
                <div className="text-xl font-bold">{handover.statistics.total_patients}</div>
                <div className="text-xs text-gray-500">المرضى</div>
              </div>
              <div className="bg-red-100 p-3 rounded-lg text-center">
                <AlertCircle className="w-5 h-5 mx-auto mb-1 text-red-600" />
                <div className="text-xl font-bold text-red-700">{handover.statistics.critical_count}</div>
                <div className="text-xs text-red-600">حرج</div>
              </div>
              <div className="bg-yellow-100 p-3 rounded-lg text-center">
                <Clock className="w-5 h-5 mx-auto mb-1 text-yellow-600" />
                <div className="text-xl font-bold text-yellow-700">{handover.statistics.pending_medications}</div>
                <div className="text-xs text-yellow-600">أدوية معلقة</div>
              </div>
              <div className="bg-blue-100 p-3 rounded-lg text-center">
                <FileText className="w-5 h-5 mx-auto mb-1 text-blue-600" />
                <div className="text-xl font-bold text-blue-700">{handover.statistics.open_orders}</div>
                <div className="text-xs text-blue-600">طلبات مفتوحة</div>
              </div>
            </div>
          </div>

          {/* Critical Patients */}
          {handover.critical_patients.length > 0 && (
            <div className="mb-6">
              <h4 className="text-lg font-semibold text-red-800 mb-3 flex items-center gap-2">
                <AlertCircle className="w-5 h-5" />
                المرضى في حالة حرجة
              </h4>
              
              <div className="space-y-3">
                {handover.critical_patients.map((patient: PatientHandover, idx: number) => (
                  <div key={idx} className="p-4 bg-red-50 border border-red-200 rounded-lg">
                    <div className="flex justify-between items-start mb-2">
                      <div>
                        <span className="font-bold text-red-900">{patient.patient_name}</span>
                        <span className="text-sm text-red-700 mr-2">({patient.mrn})</span>
                      </div>
                      <span className="badge-critical">حرج</span>
                    </div>
                    <div className="text-sm text-red-700 mb-2">
                      السرير: {patient.bed_number} | التشخيص: {patient.diagnosis}
                    </div>
                    {patient.deterioration_flags.length > 0 && (
                      <div className="flex gap-2 mt-2">
                        {patient.deterioration_flags.map((flag, fidx) => (
                          <span key={fidx} className="text-xs bg-red-200 text-red-800 px-2 py-1 rounded">
                            ⚠️ {flag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Patient Handover Cards */}
          <div className="space-y-4">
            <h4 className="text-lg font-semibold text-gray-900">تفاصيل المرضى (SBAR)</h4>
            
            {handover.patient_handovers.map((patient: PatientHandover, idx: number) => (
              <div key={idx} className="border border-gray-200 rounded-lg overflow-hidden">
                {/* Patient Header */}
                <div className={`p-4 ${patient.is_critical ? 'bg-red-50' : 'bg-gray-50'}`}>
                  <div className="flex justify-between items-center">
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                        patient.is_critical ? 'bg-red-200' : 'bg-gray-200'
                      }`}>
                        <span className={`font-bold ${patient.is_critical ? 'text-red-700' : 'text-gray-700'}`}>
                          {patient.bed_number}
                        </span>
                      </div>
                      <div>
                        <div className="font-bold text-gray-900">{patient.patient_name}</div>
                        <div className="text-sm text-gray-600">{patient.mrn} | {patient.diagnosis}</div>
                      </div>
                    </div>
                    {patient.is_critical && <span className="badge-critical">حرج</span>}
                  </div>
                </div>
                
                {/* SBAR Content */}
                <div className="p-4 space-y-3">
                  <div>
                    <span className="font-semibold text-blue-700">S - Situation:</span>
                    <p className="text-gray-700 text-sm mt-1">{patient.situation}</p>
                  </div>
                  <div>
                    <span className="font-semibold text-blue-700">B - Background:</span>
                    <p className="text-gray-700 text-sm mt-1">{patient.background}</p>
                  </div>
                  <div>
                    <span className="font-semibold text-blue-700">A - Assessment:</span>
                    <p className="text-gray-700 text-sm mt-1">{patient.assessment}</p>
                  </div>
                  <div>
                    <span className="font-semibold text-blue-700">R - Recommendation:</span>
                    <p className="text-gray-700 text-sm mt-1">{patient.recommendation}</p>
                  </div>
                  
                  {/* Tasks */}
                  {(patient.pending_medications.length > 0 || patient.open_orders.length > 0) && (
                    <div className="mt-3 pt-3 border-t border-gray-200">
                      {patient.pending_medications.length > 0 && (
                        <div className="mb-2">
                          <span className="text-sm font-medium text-yellow-700">أدوية معلقة:</span>
                          <div className="flex flex-wrap gap-2 mt-1">
                            {patient.pending_medications.map((med, midx) => (
                              <span key={midx} className="text-xs bg-yellow-100 text-yellow-800 px-2 py-1 rounded">
                                {med.name} ({med.time})
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                      {patient.open_orders.length > 0 && (
                        <div>
                          <span className="text-sm font-medium text-blue-700">طلبات مفتوحة:</span>
                          <div className="flex flex-wrap gap-2 mt-1">
                            {patient.open_orders.map((order, oidx) => (
                              <span key={oidx} className="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded">
                                {order.type}: {order.description}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Approval Actions */}
          {showApproval && (
            <div className="flex gap-3 pt-6 mt-6 border-t border-gray-200">
              <button
                onClick={handleApprove}
                className="btn-primary flex items-center gap-2"
              >
                <CheckCircle className="w-4 h-4" />
                اعتماد ومشاركة مع الوردية القادمة
              </button>
              <button
                onClick={() => setShowApproval(false)}
                className="btn-secondary"
              >
                تعديل
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
