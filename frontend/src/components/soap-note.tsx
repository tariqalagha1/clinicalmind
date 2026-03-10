'use client';

import { useState, useRef, useEffect } from 'react';
import { Mic, FileText, Send, CheckCircle, AlertCircle, StopCircle, Bot } from 'lucide-react';
import { VoiceAssistant } from './voice-assistant';

interface SoapNote {
  subjective: string;
  objective: string;
  assessment: string;
  plan: string;
  icd_codes: Array<{ code: string; description: string; confidence: number }>;
  drug_alerts: Array<{ drug1: string; drug2: string; severity: string; description: string }>;
  confidence_score: number;
}

interface SoapNoteGeneratorProps {
  language?: 'ar' | 'en';
}

export function SoapNoteGenerator({ language = 'ar' }: SoapNoteGeneratorProps) {
  const [inputText, setInputText] = useState('');
  const [inputMethod, setInputMethod] = useState<'text' | 'voice' | 'ai'>('text');
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedNote, setGeneratedNote] = useState<SoapNote | null>(null);
  const [showApproval, setShowApproval] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [transcript, setTranscript] = useState('');
  const [showVoiceAssistant, setShowVoiceAssistant] = useState(false);
  const recognitionRef = useRef<any>(null);
  const recognitionArRef = useRef<any>(null);
  const recognitionEnRef = useRef<any>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const handleGenerate = async () => {
    if (!inputText.trim()) return;
    
    setIsGenerating(true);
    
    // Simulate API call
    setTimeout(() => {
      setGeneratedNote({
        subjective: 'المريض يشتكي من ألم صدري حاد منذ ساعتين. يصف الألم بأنه ضاغط ويشع إلى الذراع اليسرى. يعاني من تعرق وغثيان. (Patient complains of severe chest pain for 2 hours, described as crushing and radiating to left arm. Associated with sweating and nausea.)',
        objective: 'الفحص البدني: ضغط الدم 150/95، معدل النبض 95، التنفس 18. ECG يظهر ارتفاع ST في الق leads الأمامية. (Physical exam: BP 150/95, HR 95, RR 18. ECG shows ST elevation in anterior leads.)',
        assessment: 'احتمال نوبة قلبية حادة (STEMI) - يتطلب تدخلاً عاجلاً. (Probable acute myocardial infarction - requires urgent intervention.)',
        plan: '1. إعطاء الأسبرين 325mg + كلوبيدوجريل 600mg\n2. استدعاء استشاري القلب فوراً\n3. تحضير للقسطرة الطارئة\n4. مراقبة في ICU\n(1. Give Aspirin 325mg + Clopidogrel 600mg\n2. Call cardiologist immediately\n3. Prepare for emergency cath\n4. Monitor in ICU)',
        icd_codes: [
          { code: 'I21.3', description: 'Acute ST elevation myocardial infarction of anterior wall', confidence: 0.92 },
          { code: 'I10', description: 'Essential hypertension', confidence: 0.78 }
        ],
        drug_alerts: [],
        confidence_score: 0.89
      });
      setShowApproval(true);
      setIsGenerating(false);
    }, 2000);
  };

  const handleApprove = () => {
    alert('تم حفظ الملاحظة في السجل الطبي');
    setShowApproval(false);
    setGeneratedNote(null);
    setInputText('');
  };

  // Voice recording functionality - supports both Arabic and English simultaneously
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRecognition) {
        // Create two recognition instances - one for Arabic, one for English
        // This allows bilingual speech recognition
        
        // Arabic recognition instance
        recognitionArRef.current = new SpeechRecognition();
        recognitionArRef.current.continuous = true;
        recognitionArRef.current.interimResults = true;
        recognitionArRef.current.lang = 'ar-SA';
        
        // English recognition instance
        recognitionEnRef.current = new SpeechRecognition();
        recognitionEnRef.current.continuous = true;
        recognitionEnRef.current.interimResults = true;
        recognitionEnRef.current.lang = 'en-US';
        
        // Use the primary language instance as the main one
        recognitionRef.current = language === 'ar' ? recognitionArRef.current : recognitionEnRef.current;
        
        const handleResult = (event: any, lang: string) => {
          let finalTranscript = '';
          
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const transcript = event.results[i][0].transcript;
            if (event.results[i].isFinal) {
              finalTranscript += transcript;
            }
          }
          
          if (finalTranscript) {
            setTranscript(prev => prev + finalTranscript);
            setInputText(prev => prev + finalTranscript);
          }
        };
        
        recognitionArRef.current.onresult = (event: any) => handleResult(event, 'ar');
        recognitionEnRef.current.onresult = (event: any) => handleResult(event, 'en');
        
        const handleError = (event: any) => {
          if (event.error !== 'no-speech' && event.error !== 'aborted') {
            console.error('Speech recognition error:', event.error);
          }
        };
        
        recognitionArRef.current.onerror = handleError;
        recognitionEnRef.current.onerror = handleError;
        
        recognitionArRef.current.onend = () => {
          if (isRecording && language === 'ar') {
            try { recognitionArRef.current.start(); } catch (e) {}
          }
        };
        
        recognitionEnRef.current.onend = () => {
          if (isRecording && language === 'en') {
            try { recognitionEnRef.current.start(); } catch (e) {}
          }
        };
      }
    }
    
    return () => {
      if (recognitionArRef.current) {
        try { recognitionArRef.current.stop(); } catch (e) {}
      }
      if (recognitionEnRef.current) {
        try { recognitionEnRef.current.stop(); } catch (e) {}
      }
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    };
  }, [language]);

  const startRecording = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      const msg = language === 'ar' 
        ? 'متصفحك لا يدعم التعرف على الصوت. يرجى استخدام Chrome أو Safari.'
        : 'Your browser does not support voice recognition. Please use Chrome or Safari.';
      alert(msg);
      return;
    }
    
    setTranscript('');
    setIsRecording(true);
    setRecordingTime(0);
    
    // Start both Arabic and English recognition for bilingual support
    if (recognitionArRef.current) {
      try {
        recognitionArRef.current.start();
      } catch (e) {
        console.log('Arabic recognition already started or error');
      }
    }
    
    if (recognitionEnRef.current) {
      try {
        recognitionEnRef.current.start();
      } catch (e) {
        console.log('English recognition already started or error');
      }
    }
    
    timerRef.current = setInterval(() => {
      setRecordingTime(prev => prev + 1);
    }, 1000);
  };

  const stopRecording = () => {
    // Stop both recognition instances
    if (recognitionArRef.current) {
      try { recognitionArRef.current.stop(); } catch (e) {}
    }
    if (recognitionEnRef.current) {
      try { recognitionEnRef.current.stop(); } catch (e) {}
    }
    setIsRecording(false);
    if (timerRef.current) {
      clearInterval(timerRef.current);
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="space-y-6">
      {/* Input Section */}
      <div className="card">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">
          إنشاء ملاحظة SOAP
          <span className="block text-sm font-normal text-gray-500">Generate SOAP Note</span>
        </h2>
        
        {/* Input Method Toggle */}
        <div className="flex gap-2 mb-4">
          <button
            onClick={() => {
              setInputMethod('text');
              if (isRecording) stopRecording();
            }}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg ${
              inputMethod === 'text' 
                ? 'bg-blue-100 text-blue-700' 
                : 'bg-gray-100 text-gray-600'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>نص</span>
          </button>
          <button
            onClick={() => setInputMethod('voice')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg ${
              inputMethod === 'voice' 
                ? 'bg-blue-100 text-blue-700' 
                : 'bg-gray-100 text-gray-600'
            }`}
          >
            <Mic className="w-4 h-4" />
            <span>صوت</span>
          </button>
          <button
            onClick={() => setShowVoiceAssistant(true)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg ${
              showVoiceAssistant 
                ? 'bg-green-100 text-green-700' 
                : 'bg-gray-100 text-gray-600 hover:bg-green-50'
            }`}
          >
            <Bot className="w-4 h-4" />
            <span>AI مساعد</span>
          </button>
        </div>

        {/* Voice Recording UI */}
        {inputMethod === 'voice' && (
          <div className="mb-4 p-4 bg-gray-50 rounded-lg border border-gray-200">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-3">
                {isRecording ? (
                  <>
                    <div className="w-3 h-3 bg-red-500 rounded-full animate-pulse" />
                    <span className="text-red-600 font-medium">جاري التسجيل... / Recording...</span>
                  </>
                ) : (
                  <div className="flex items-center gap-2">
                    <span className="text-gray-600">اضغط للتسجيل / Click to record</span>
                    <span className="text-xs bg-blue-100 text-blue-700 px-2 py-1 rounded-full">يُدعم العربية + English / Bilingual</span>
                  </div>
                )}
              </div>
              {isRecording && (
                <span className="text-lg font-mono text-gray-700">{formatTime(recordingTime)}</span>
              )}
            </div>
            
            <div className="flex gap-2">
              {!isRecording ? (
                <button
                  onClick={startRecording}
                  className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
                >
                  <Mic className="w-4 h-4" />
                  بدء التسجيل / Start Recording
                </button>
              ) : (
                <button
                  onClick={stopRecording}
                  className="flex items-center gap-2 px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-colors"
                >
                  <StopCircle className="w-4 h-4" />
                  إيقاف / Stop
                </button>
              )}
            </div>
            
            {transcript && (
              <div className="mt-3 p-3 bg-white rounded border">
                <p className="text-sm text-gray-600 mb-1">النص المُحوّل / Transcript:</p>
                <p className="text-gray-800" dir="rtl">{transcript}</p>
              </div>
            )}
          </div>
        )}

        {/* Text Input */}
        <textarea
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder="صف الحالة السريرية... (Describe the clinical encounter...)"
          className="input-field h-32 mb-4"
          dir="rtl"
        />

        {/* Generate Button */}
        <button
          onClick={handleGenerate}
          disabled={isGenerating || !inputText.trim()}
          className="btn-primary flex items-center gap-2 disabled:opacity-50"
        >
          {isGenerating ? (
            <>
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              جاري التوليد...
            </>
          ) : (
            <>
              <Send className="w-4 h-4" />
              توليد الملاحظة
            </>
          )}
        </button>
      </div>

      {/* Generated Note */}
      {generatedNote && (
        <div className="card border-2 border-blue-200">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-gray-900">
              مسودة الملاحظة
              <span className="block text-sm font-normal text-gray-500">Note Draft</span>
            </h3>
            <span className="badge bg-blue-100 text-blue-800">
              ثقة: {(generatedNote.confidence_score * 100).toFixed(0)}%
            </span>
          </div>

          {/* SOAP Sections */}
          <div className="space-y-4 mb-6">
            <div className="bg-gray-50 p-4 rounded-lg">
              <h4 className="font-medium text-gray-700 mb-2">Subjective / الموضوعي</h4>
              <p className="text-gray-600 text-sm leading-relaxed">{generatedNote.subjective}</p>
            </div>
            
            <div className="bg-gray-50 p-4 rounded-lg">
              <h4 className="font-medium text-gray-700 mb-2">Objective / الموضوعي</h4>
              <p className="text-gray-600 text-sm leading-relaxed">{generatedNote.objective}</p>
            </div>
            
            <div className="bg-gray-50 p-4 rounded-lg">
              <h4 className="font-medium text-gray-700 mb-2">Assessment / التقييم</h4>
              <p className="text-gray-600 text-sm leading-relaxed">{generatedNote.assessment}</p>
            </div>
            
            <div className="bg-gray-50 p-4 rounded-lg">
              <h4 className="font-medium text-gray-700 mb-2">Plan / الخطة</h4>
              <p className="text-gray-600 text-sm leading-relaxed whitespace-pre-line">{generatedNote.plan}</p>
            </div>
          </div>

          {/* ICD Codes */}
          <div className="mb-6">
            <h4 className="font-medium text-gray-700 mb-2">ICD Codes</h4>
            <div className="flex flex-wrap gap-2">
              {generatedNote.icd_codes.map((code, idx) => (
                <div key={idx} className="bg-blue-50 px-3 py-2 rounded-lg">
                  <span className="font-mono font-medium text-blue-700">{code.code}</span>
                  <span className="text-xs text-gray-600 block">{code.description}</span>
                  <span className="text-xs text-blue-600">{(code.confidence * 100).toFixed(0)}% confidence</span>
                </div>
              ))}
            </div>
          </div>

          {/* Drug Alerts */}
          {generatedNote.drug_alerts.length > 0 && (
            <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg">
              <div className="flex items-center gap-2 mb-2">
                <AlertCircle className="w-5 h-5 text-red-600" />
                <h4 className="font-medium text-red-800">تنبيهات الأدوية / Drug Alerts</h4>
              </div>
              {generatedNote.drug_alerts.map((alert, idx) => (
                <div key={idx} className="text-sm text-red-700">
                  {alert.drug1} + {alert.drug2}: {alert.description}
                </div>
              ))}
            </div>
          )}

          {/* Approval Actions */}
          {showApproval && (
            <div className="flex gap-3 pt-4 border-t border-gray-200">
              <button
                onClick={handleApprove}
                className="btn-primary flex items-center gap-2"
              >
                <CheckCircle className="w-4 h-4" />
                موافقة وحفظ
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

      {/* Voice Assistant Modal */}
      {showVoiceAssistant && (
        <VoiceAssistant
          language={language}
          onSaveNote={(note) => {
            setInputText(note);
            setShowVoiceAssistant(false);
          }}
          onCancel={() => setShowVoiceAssistant(false)}
        />
      )}
    </div>
  );
}
