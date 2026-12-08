import React, { useState, useRef, useEffect } from 'react';
import { 
  Send, 
  X, 
  User, 
  Minimize2, 
  Maximize2,
  RefreshCw
} from 'lucide-react';
import { askVayuCopilot, type TelemetryContext } from '../../services/geminiService';
import { VayuAvatar, type VayuMood } from './VayuAvatar';

interface Message {
  id: string;
  sender: 'ai' | 'user';
  text: string;
  timestamp: string;
}

interface VayuAICopilotProps {
  telemetryContext?: TelemetryContext;
  mode?: 'floating' | 'dedicated';
  externalPrompt?: string | null;
  onClearExternalPrompt?: () => void;
}

const SUGGESTED_QUESTIONS = [
  '🏃 Is it safe to go outside right now?',
  '🚴 Is it a good time to cycle?',
  '☂️ Should I carry an umbrella today?',
  '😷 Should I wear a mask today?',
  '🗺️ Find a cleaner commute route',
  '📊 Explain today\'s AQI score',
  '📍 What is the air quality near my location?'
];

export const VayuAICopilot: React.FC<VayuAICopilotProps> = ({ 
  telemetryContext,
  mode = 'floating',
  externalPrompt,
  onClearExternalPrompt,
}) => {
  const isDedicated = mode === 'dedicated';
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [isMinimized, setIsMinimized] = useState<boolean>(false);
  const [input, setInput] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const speakingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'welcome',
      sender: 'ai',
      text: `Hello! I'm **Vayu**, your atmospheric intelligence companion for Bengaluru. 

I'm continuously analyzing real-time air quality, weather conditions, and pollution trends across the city. How can I assist your health, commute, or outdoor routines today?`,
      timestamp: 'Active',
    },
  ]);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Compute dynamic mascot mood
  const currentMood: VayuMood = loading
    ? 'thinking'
    : isSpeaking
    ? 'speaking'
    : (telemetryContext?.aqi && telemetryContext.aqi > 150)
    ? 'concerned'
    : (telemetryContext?.aqi && telemetryContext.aqi <= 100)
    ? 'happy'
    : 'idle';

  useEffect(() => {
    return () => {
      if (speakingTimerRef.current) clearTimeout(speakingTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (isOpen && !isMinimized) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen, isMinimized]);

  const handleSend = async (questionText?: string) => {
    const q = (questionText || input).trim();
    if (!q || loading) return;

    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    const userMsg: Message = {
      id: Date.now().toString(),
      sender: 'user',
      text: q,
      timestamp: timeStr,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const response = await askVayuCopilot(q, telemetryContext);
      const aiMsg: Message = {
        id: (Date.now() + 1).toString(),
        sender: 'ai',
        text: response,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, aiMsg]);
      setIsSpeaking(true);
      if (speakingTimerRef.current) clearTimeout(speakingTimerRef.current);
      speakingTimerRef.current = setTimeout(() => setIsSpeaking(false), 3200);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to reach Gemini AI.';
      const errorMsg: Message = {
        id: (Date.now() + 1).toString(),
        sender: 'ai',
        text: `⚠️ **Unable to complete analysis**: ${msg}`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setLoading(false);
    }
  };

  const handleSendRef = useRef(handleSend);
  useEffect(() => {
    handleSendRef.current = handleSend;
  });

  useEffect(() => {
    if (externalPrompt && externalPrompt.trim()) {
      const promptText = externalPrompt;
      const timer = setTimeout(() => {
        setIsOpen(true);
        setIsMinimized(false);
        void handleSendRef.current(promptText);
        if (onClearExternalPrompt) onClearExternalPrompt();
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [externalPrompt, onClearExternalPrompt]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSend();
    }
  };

  // Render text with basic markdown formatting (*bold*, lists)
  const renderFormattedText = (rawText: string) => {
    return rawText.split('\n').map((line, idx) => {
      if (!line.trim()) {
        return <div key={idx} className="h-2" />;
      }
      if (line.trim().startsWith('* ') || line.trim().startsWith('- ')) {
        const itemContent = line.trim().replace(/^[-*]\s+/, '');
        return (
          <div key={idx} className="flex items-start gap-2 ml-2 my-1">
            <span className="text-teal-atmospheric font-bold">•</span>
            <span>{parseInlineFormatting(itemContent)}</span>
          </div>
        );
      }
      return (
        <p key={idx} className="my-1 leading-relaxed">
          {parseInlineFormatting(line)}
        </p>
      );
    });
  };

  const parseInlineFormatting = (text: string) => {
    const parts = text.split(/(\*\*.*?\*\*)/g);
    return parts.map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return <strong key={i} className="font-semibold text-teal-deep">{part.slice(2, -2)}</strong>;
      }
      return part;
    });
  };

  // ==========================================
  // DEDICATED SCREEN VIEW (FOR /vayu-ai ROUTE)
  // ==========================================
  if (isDedicated) {
    return (
      <div className="flex flex-col h-[calc(100vh-140px)] max-w-4xl mx-auto bg-white rounded-3xl border border-teal-mist shadow-nature-md overflow-hidden">
        {/* Dedicated Chat Header with Animated Avatar */}
        <div className="px-6 py-4 bg-teal-cloudWhite border-b border-teal-mist flex items-center justify-between">
          <div className="flex items-center gap-3.5">
            <VayuAvatar mood={currentMood} size="md" />
            <div>
              <div className="flex items-center gap-2">
                <h2 
                  className="font-serif font-bold text-lg sm:text-xl text-teal-deep tracking-tight"
                  style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                >
                  Vayu Assistant
                </h2>
                <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-teal-mist/60 text-teal-deep border border-teal-blueGrey/40 font-mono font-medium">
                  {currentMood === 'thinking'
                    ? 'Thinking...'
                    : currentMood === 'speaking'
                    ? 'Speaking'
                    : currentMood === 'concerned'
                    ? 'Air Caution'
                    : 'Ready'}
                </span>
              </div>
              <p className="text-xs text-teal-storm flex items-center gap-1.5 mt-0.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block animate-pulse"></span>
                Context: {telemetryContext?.stationName || 'Bengaluru Central'} (AQI {telemetryContext?.aqi ?? '—'})
              </p>
            </div>
          </div>
        </div>

        {/* Telemetry Summary Bar */}
        {telemetryContext && (
          <div className="px-6 py-2.5 bg-teal-cloudWhite/70 border-b border-teal-mist/60 flex flex-wrap items-center justify-between text-xs text-teal-storm gap-2">
            <span>
              Real-time Air Quality: <strong className="text-teal-deep font-semibold">AQI {telemetryContext.aqi ?? '—'}</strong> ({telemetryContext.category || 'Live'})
            </span>
          </div>
        )}

        {/* Chat Messages */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 text-xs sm:text-sm bg-[#FAFDFD]">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex items-start gap-3 ${
                msg.sender === 'user' ? 'flex-row-reverse' : 'flex-row'
              }`}
            >
              {msg.sender === 'user' ? (
                <div className="w-8 h-8 rounded-full bg-teal-mist text-teal-deep flex items-center justify-center flex-shrink-0 text-xs shadow-sm">
                  <User className="w-4 h-4" />
                </div>
              ) : (
                <div className="flex-shrink-0">
                  <VayuAvatar mood={currentMood} size="sm" interactive={false} />
                </div>
              )}

              <div
                className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-4 py-3 leading-relaxed shadow-nature-sm ${
                  msg.sender === 'user'
                    ? 'bg-teal-deep text-white rounded-tr-none'
                    : 'bg-white border border-teal-mist text-teal-deep rounded-tl-none'
                }`}
              >
                {renderFormattedText(msg.text)}
                <div
                  className={`text-[10px] mt-1.5 text-right ${
                    msg.sender === 'user' ? 'text-teal-mist/70' : 'text-teal-storm/70'
                  }`}
                >
                  {msg.timestamp}
                </div>
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex items-center gap-3 text-xs text-teal-storm pl-2 py-2">
              <VayuAvatar mood="thinking" size="sm" interactive={false} />
              <div className="flex items-center gap-1.5">
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-teal-atmospheric" />
                <span>Vayu is synthesizing environmental telemetry...</span>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Quick Suggestion Chips */}
        {messages.length <= 4 && (
          <div className="px-6 py-2.5 bg-white border-t border-teal-mist/60 overflow-x-auto">
            <div className="text-[10px] text-teal-storm uppercase font-bold tracking-wider mb-1.5">
              Suggested Questions:
            </div>
            <div className="flex flex-wrap gap-1.5">
              {SUGGESTED_QUESTIONS.map((q, idx) => (
                <button
                  key={idx}
                  onClick={() => handleSend(q)}
                  disabled={loading}
                  className="text-xs text-left px-3 py-1.5 rounded-full bg-teal-cloudWhite border border-teal-mist hover:border-teal-deep/50 text-teal-deep transition-all touch-manipulation"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Input Bar */}
        <div className="p-4 bg-white border-t border-teal-mist flex items-center gap-3">
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask Vayu about Bengaluru air, weather, routes, or workouts..."
            disabled={loading}
            className="flex-1 px-4 py-2.5 text-xs sm:text-sm rounded-xl border border-teal-mist bg-teal-cloudWhite/50 focus:outline-none focus:ring-2 focus:ring-teal-deep text-teal-deep placeholder:text-teal-storm/70"
          />
          <button
            onClick={() => handleSend()}
            disabled={loading || !input.trim()}
            className="p-3 rounded-xl bg-teal-deep text-white hover:bg-teal-storm disabled:opacity-40 transition-colors flex items-center justify-center touch-manipulation flex-shrink-0 shadow-nature-sm"
            title="Send"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  // ==========================================
  // FLOATING WIDGET VIEW
  // ==========================================
  return (
    <div className="fixed bottom-20 md:bottom-6 right-4 md:right-6 z-40 flex flex-col items-end">
      {/* Floating Animated Avatar Button */}
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          className="group flex items-center gap-2.5 px-3.5 py-2 rounded-full bg-teal-deep text-white shadow-nature-lg hover:bg-teal-storm transition-all transform hover:scale-105 border border-white/20 select-none"
          title="Chat with Vayu"
        >
          <div className="relative">
            <VayuAvatar mood={currentMood} size="sm" interactive={false} />
            <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-teal-atmospheric opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-teal-mist"></span>
            </span>
          </div>
          <span className="font-serif text-xs sm:text-sm font-semibold tracking-wide flex items-center gap-1.5">
            Ask Vayu
          </span>
        </button>
      )}

      {/* Floating Chat Modal */}
      {isOpen && (
        <div 
          className={`flex flex-col bg-white rounded-3xl shadow-nature-lg border border-teal-mist overflow-hidden transition-all duration-200 ${
            isMinimized 
              ? 'w-80 h-16' 
              : 'w-[92vw] sm:w-[420px] h-[580px] max-h-[85vh]'
          }`}
        >
          {/* Header */}
          <div className="px-4 py-3 bg-teal-deep text-white flex items-center justify-between border-b border-teal-950 select-none">
            <div className="flex items-center gap-2.5">
              <VayuAvatar mood={currentMood} size="sm" interactive={false} />
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="font-serif font-bold text-sm tracking-tight text-white">Vayu</span>
                  <span className="text-[9px] px-1.5 py-0.2 rounded-full bg-white/10 text-teal-mist border border-white/10 font-mono">
                    AI Companion
                  </span>
                </div>
                <div className="text-[10px] text-teal-mist/80">
                  {telemetryContext?.stationName || 'Bengaluru'} (AQI {telemetryContext?.aqi ?? '—'})
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={() => setIsMinimized(!isMinimized)}
                className="p-1.5 text-teal-mist hover:text-white rounded-lg hover:bg-white/10 transition-colors"
                title={isMinimized ? 'Expand' : 'Minimize'}
              >
                {isMinimized ? <Maximize2 className="w-3.5 h-3.5" /> : <Minimize2 className="w-3.5 h-3.5" />}
              </button>
              <button
                onClick={() => setIsOpen(false)}
                className="p-1.5 text-teal-mist hover:text-white rounded-lg hover:bg-white/10 transition-colors"
                title="Close"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {!isMinimized && (
            <>
              {/* Message History */}
              <div className="flex-1 overflow-y-auto p-3.5 space-y-3 text-xs bg-[#FAFDFD]">
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex items-start gap-2.5 ${
                      msg.sender === 'user' ? 'flex-row-reverse' : 'flex-row'
                    }`}
                  >
                    {msg.sender === 'user' ? (
                      <div className="w-6 h-6 rounded-full bg-teal-mist text-teal-deep flex items-center justify-center flex-shrink-0 text-[10px]">
                        <User className="w-3.5 h-3.5" />
                      </div>
                    ) : (
                      <div className="flex-shrink-0">
                        <VayuAvatar mood={currentMood} size="sm" interactive={false} />
                      </div>
                    )}

                    <div
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 leading-relaxed shadow-nature-sm ${
                        msg.sender === 'user'
                          ? 'bg-teal-deep text-white rounded-tr-none'
                          : 'bg-white border border-teal-mist text-teal-deep rounded-tl-none'
                      }`}
                    >
                      {renderFormattedText(msg.text)}
                      <div
                        className={`text-[9px] mt-1 text-right ${
                          msg.sender === 'user' ? 'text-teal-mist/70' : 'text-teal-storm/70'
                        }`}
                      >
                        {msg.timestamp}
                      </div>
                    </div>
                  </div>
                ))}

                {loading && (
                  <div className="flex items-center gap-2 text-xs text-teal-storm pl-2 py-1.5">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-teal-atmospheric" />
                    <span>Vayu is analyzing telemetry...</span>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>

              {/* Quick Inquiry Chips */}
              {messages.length <= 3 && (
                <div className="px-3 py-2 bg-white border-t border-teal-mist/60 overflow-x-auto">
                  <div className="text-[10px] text-teal-storm uppercase font-bold tracking-wider mb-1">
                    Quick Questions:
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {SUGGESTED_QUESTIONS.slice(0, 5).map((q, idx) => (
                      <button
                        key={idx}
                        onClick={() => handleSend(q)}
                        disabled={loading}
                        className="text-[11px] text-left px-2.5 py-1 rounded-full bg-teal-cloudWhite border border-teal-mist hover:border-teal-deep/50 text-teal-deep transition-all truncate max-w-full"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Chat Input */}
              <div className="p-3 bg-white border-t border-teal-mist flex items-center gap-2">
                <input
                  ref={inputRef}
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Ask Vayu about air, cycling, or routes..."
                  disabled={loading}
                  className="flex-1 px-3 py-2 text-xs rounded-xl border border-teal-mist bg-teal-cloudWhite/60 focus:outline-none focus:ring-1 focus:ring-teal-deep text-teal-deep placeholder:text-teal-storm/70"
                />
                <button
                  onClick={() => handleSend()}
                  disabled={loading || !input.trim()}
                  className="p-2.5 rounded-xl bg-teal-deep text-white hover:bg-teal-storm disabled:opacity-40 transition-colors flex items-center justify-center shadow-nature-sm"
                  title="Send"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
