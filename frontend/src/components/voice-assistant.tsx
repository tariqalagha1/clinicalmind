'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import { Mic, PhoneOff, MessageSquare, Save, X, Bot, User } from 'lucide-react';

interface VoiceAssistantProps {
  onSaveNote: (note: string) => void;
  onCancel: () => void;
  language?: 'ar' | 'en';
}

interface Message {
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

export function VoiceAssistant({ onSaveNote, onCancel, language = 'ar' }: VoiceAssistantProps) {
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [transcript, setTranscript] = useState('');
  const [finalNote, setFinalNote] = useState('');
  const [showSaveDialog, setShowSaveDialog] = useState(false);
  
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const dataChannelRef = useRef<RTCDataChannel | null>(null);
  const audioElementRef = useRef<HTMLAudioElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom of messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Initialize audio element
  useEffect(() => {
    audioElementRef.current = new Audio();
    return () => {
      if (audioElementRef.current) {
        audioElementRef.current.pause();
        audioElementRef.current = null;
      }
    };
  }, []);

  const connectToOpenAI = useCallback(async () => {
    setIsConnecting(true);
    
    try {
      // Get ephemeral token from backend (secure approach)
      const authToken = localStorage.getItem('auth_token');
      if (!authToken) {
        alert(language === 'ar' 
          ? 'يرجى تسجيل الدخول أولاً'
          : 'Please login first'
        );
        setIsConnecting(false);
        return;
      }
      
      const tokenResponse = await fetch('/api/realtime/token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({
          voice: language === 'ar' ? 'shimmer' : 'alloy',
          instructions: language === 'ar' 
            ? 'أنت مساعد طبي ذكي متخصص في تسجيل الملاحظات السريرية.'
            : 'You are an intelligent medical assistant specialized in recording clinical notes.'
        })
      });
      
      if (!tokenResponse.ok) {
        throw new Error('Failed to get realtime token');
      }
      
      const { token } = await tokenResponse.json();
      
      if (!token) {
        alert('Failed to get OpenAI token. Please check your API key configuration.');
        setIsConnecting(false);
        return;
      }

      // Create peer connection
      const pc = new RTCPeerConnection();
      peerConnectionRef.current = pc;

      // Set up audio output
      pc.ontrack = (e) => {
        if (audioElementRef.current) {
          audioElementRef.current.srcObject = e.streams[0];
          audioElementRef.current.play().catch(console.error);
        }
      };

      // Get microphone access
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          sampleRate: 24000
        }
      });

      // Add tracks to peer connection
      mediaStream.getTracks().forEach(track => {
        pc.addTrack(track, mediaStream);
      });

      // Create data channel for events
      const dataChannel = pc.createDataChannel('oai-events');
      dataChannelRef.current = dataChannel;

      dataChannel.onopen = () => {
        console.log('Data channel opened');
        
        // Send initial configuration
        const config = {
          type: 'session.update',
          session: {
            modalities: ['text', 'audio'],
            instructions: language === 'ar' 
              ? `أنت مساعد طبي ذكي متخصص في تسجيل الملاحظات السريرية. 
                 استمع إلى الطبيب بعناية واطرح أسئلة توضيحية عند الحاجة.
                 يمكنك التحدث بالعربية أو الإنجليزية حسب لغة الطبيب.
                 في النهاية، قم بتجميع الملاحظة بصيغة SOAP.
                 كن مهذباً ومحترفاً.`
              : `You are an intelligent medical assistant specialized in recording clinical notes.
                 Listen carefully to the physician and ask clarifying questions when needed.
                 You can speak Arabic or English depending on the physician's language.
                 At the end, compile the note in SOAP format.
                 Be polite and professional.`,
            voice: language === 'ar' ? 'shimmer' : 'alloy',
            input_audio_format: 'pcm16',
            output_audio_format: 'pcm16',
            input_audio_transcription: {
              model: 'whisper-1',
              language: language === 'ar' ? 'ar' : 'en'
            },
            turn_detection: {
              type: 'server_vad',
              threshold: 0.5,
              prefix_padding_ms: 300,
              silence_duration_ms: 500
            }
          }
        };
        
        dataChannel.send(JSON.stringify(config));
        
        // Request response creation
        const responseConfig = {
          type: 'response.create',
          response: {
            modalities: ['text', 'audio'],
            instructions: language === 'ar'
              ? 'مرحباً دكتور! أنا مساعدك الذكي لتسجيل الملاحظات السريرية. يمكنك البدء بإخباري عن حالة المريض.'
              : 'Hello Doctor! I am your intelligent assistant for recording clinical notes. You can start by telling me about the patient case.'
          }
        };
        
        dataChannel.send(JSON.stringify(responseConfig));
      };

      dataChannel.onmessage = (event) => {
        const message = JSON.parse(event.data);
        console.log('Received:', message);
        
        switch (message.type) {
          case 'response.audio_transcript.done':
            // AI finished speaking
            setMessages(prev => [...prev, {
              role: 'assistant',
              content: message.transcript,
              timestamp: new Date()
            }]);
            break;
            
          case 'conversation.item.input_audio_transcription.completed':
            // User finished speaking
            setMessages(prev => [...prev, {
              role: 'user',
              content: message.transcript,
              timestamp: new Date()
            }]);
            setTranscript(prev => prev + ' ' + message.transcript);
            break;
            
          case 'response.done':
            // Check if AI generated a final note
            if (message.response?.output?.[0]?.content?.[0]?.text) {
              const text = message.response.output[0].content[0].text;
              if (text.includes('SOAP') || text.includes('Subjective') || text.includes('الموضوعي')) {
                setFinalNote(text);
                setShowSaveDialog(true);
              }
            }
            break;
            
          case 'error':
            console.error('OpenAI error:', message.error);
            break;
        }
      };

      // Create offer
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      // Connect to OpenAI Real-Time API using ephemeral token
      const response = await fetch('https://api.openai.com/v1/realtime?model=gpt-4o-realtime-preview-2024-10-01', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/sdp'
        },
        body: offer.sdp
      });

      if (!response.ok) {
        throw new Error(`Failed to connect: ${response.status}`);
      }

      const answerSdp = await response.text();
      
      await pc.setRemoteDescription({
        type: 'answer',
        sdp: answerSdp
      });

      setIsConnected(true);
      setIsConnecting(false);
      
      // Add initial system message
      setMessages([{
        role: 'assistant',
        content: language === 'ar' 
          ? 'مرحباً دكتور! أنا مساعدك الذكي. أخبرني عن حالة المريض وسأساعدك في تسجيل الملاحظة.'
          : 'Hello Doctor! I am your intelligent assistant. Tell me about the patient case and I will help you record the note.',
        timestamp: new Date()
      }]);
      
    } catch (error) {
      console.error('Connection error:', error);
      alert(language === 'ar' 
        ? 'فشل الاتصال. يرجى التحقق من مفتاح API والمحاولة مرة أخرى.'
        : 'Connection failed. Please check your API key and try again.'
      );
      setIsConnecting(false);
    }
  }, [language]);

  const disconnect = useCallback(() => {
    if (dataChannelRef.current) {
      dataChannelRef.current.close();
    }
    if (peerConnectionRef.current) {
      peerConnectionRef.current.close();
    }
    if (audioElementRef.current) {
      audioElementRef.current.pause();
      audioElementRef.current.srcObject = null;
    }
    setIsConnected(false);
  }, []);

  const handleSave = () => {
    if (finalNote) {
      onSaveNote(finalNote);
    }
    disconnect();
  };

  const handleRequestFinalNote = () => {
    if (dataChannelRef.current && isConnected) {
      const request = {
        type: 'conversation.item.create',
        item: {
          type: 'message',
          role: 'user',
          content: [{
            type: 'input_text',
            text: language === 'ar'
              ? 'الرجاء تجميع الملاحظة السريرية بصيغة SOAP بناءً على ما تم مناقشته.'
              : 'Please compile the clinical note in SOAP format based on our discussion.'
          }]
        }
      };
      
      dataChannelRef.current.send(JSON.stringify(request));
      
      // Trigger response
      dataChannelRef.current.send(JSON.stringify({ type: 'response.create' }));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-blue-600 rounded-full flex items-center justify-center">
              <Bot className="w-6 h-6 text-white" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-gray-900">
                {language === 'ar' ? 'المساعد الصوتي الذكي' : 'AI Voice Assistant'}
              </h2>
              <p className="text-xs text-gray-500">
                {isConnected 
                  ? (language === 'ar' ? 'متصل - يمكنك التحدث الآن' : 'Connected - You can speak now')
                  : (language === 'ar' ? 'غير متصل' : 'Disconnected')
                }
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              disconnect();
              onCancel();
            }}
            className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 min-h-[300px] max-h-[400px]">
          {messages.map((message, index) => (
            <div
              key={index}
              className={`flex gap-3 ${message.role === 'user' ? 'flex-row-reverse' : ''}`}
            >
              <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
                message.role === 'user' ? 'bg-blue-100' : 'bg-green-100'
              }`}>
                {message.role === 'user' ? (
                  <User className="w-4 h-4 text-blue-600" />
                ) : (
                  <Bot className="w-4 h-4 text-green-600" />
                )}
              </div>
              <div className={`max-w-[80%] p-3 rounded-lg ${
                message.role === 'user' 
                  ? 'bg-blue-600 text-white' 
                  : 'bg-gray-100 text-gray-800'
              }`}>
                <p className="text-sm whitespace-pre-wrap">{message.content}</p>
                <span className="text-xs opacity-70 mt-1 block">
                  {message.timestamp.toLocaleTimeString()}
                </span>
              </div>
            </div>
          ))}
          <div ref={messagesEndRef} />
        </div>

        {/* Controls */}
        <div className="p-4 border-t border-gray-200">
          {!isConnected ? (
            <button
              onClick={connectToOpenAI}
              disabled={isConnecting}
              className="w-full py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {isConnecting ? (
                <>
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  {language === 'ar' ? 'جاري الاتصال...' : 'Connecting...'}
                </>
              ) : (
                <>
                  <Mic className="w-5 h-5" />
                  {language === 'ar' ? 'بدء المحادثة الصوتية' : 'Start Voice Conversation'}
                </>
              )}
            </button>
          ) : (
            <div className="space-y-3">
              {/* Recording Indicator */}
              <div className="flex items-center justify-center gap-2 text-gray-600">
                <div className="w-3 h-3 bg-red-500 rounded-full animate-pulse" />
                <span className="text-sm">
                  {language === 'ar' ? 'جاري التسجيل... تحدث الآن' : 'Recording... Speak now'}
                </span>
              </div>

              {/* Action Buttons */}
              <div className="flex gap-2">
                <button
                  onClick={handleRequestFinalNote}
                  className="flex-1 py-2 px-4 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors flex items-center justify-center gap-2"
                >
                  <MessageSquare className="w-4 h-4" />
                  {language === 'ar' ? 'إنشاء الملاحظة النهائية' : 'Generate Final Note'}
                </button>
                
                <button
                  onClick={disconnect}
                  className="flex-1 py-2 px-4 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors flex items-center justify-center gap-2"
                >
                  <PhoneOff className="w-4 h-4" />
                  {language === 'ar' ? 'إنهاء المحادثة' : 'End Conversation'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Save Dialog */}
        {showSaveDialog && (
          <div className="absolute inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 rounded-2xl">
            <div className="bg-white rounded-lg p-6 max-w-lg w-full">
              <h3 className="text-lg font-semibold mb-4">
                {language === 'ar' ? 'الملاحظة المُنشأة' : 'Generated Note'}
              </h3>
              <div className="bg-gray-50 p-4 rounded-lg max-h-60 overflow-y-auto mb-4">
                <pre className="text-sm whitespace-pre-wrap">{finalNote}</pre>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={handleSave}
                  className="flex-1 py-2 px-4 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center justify-center gap-2"
                >
                  <Save className="w-4 h-4" />
                  {language === 'ar' ? 'حفظ الملاحظة' : 'Save Note'}
                </button>
                <button
                  onClick={() => setShowSaveDialog(false)}
                  className="flex-1 py-2 px-4 bg-gray-200 text-gray-800 rounded-lg hover:bg-gray-300 transition-colors"
                >
                  {language === 'ar' ? 'متابعة المحادثة' : 'Continue Conversation'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
