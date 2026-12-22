import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  AlertCircle,
  BookOpen,
  Loader2,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';

type SubjectId = 'all' | 'physics' | 'chemistry' | 'biology';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

const SUBJECT_OPTIONS: Array<{ id: SubjectId; label: string }> = [
  { id: 'all', label: 'সব বিষয়' },
  { id: 'physics', label: 'পদার্থ' },
  { id: 'chemistry', label: 'রসায়ন' },
  { id: 'biology', label: 'জীববিজ্ঞান' },
];

const STARTER_PROMPTS: Record<SubjectId, string[]> = {
  all: [
    'মায়ের দোয়া একাডেমি ও ভর্তির নিয়ম বলো',
    'রবিন স্যার ও ব্যাচগুলো সম্পর্কে বলো',
    'ওহমের সূত্র সহজভাবে বোঝাও',
  ],
  physics: [
    'নিউটনের দ্বিতীয় সূত্র উদাহরণসহ বলো',
    'বেগ ও দ্রুতির পার্থক্য কী?',
    'কাজ, ক্ষমতা ও শক্তির সম্পর্ক',
  ],
  chemistry: [
    'আয়নিক ও সমযোজী বন্ধনের পার্থক্য',
    'pH স্কেল কী এবং এর ব্যবহার',
    'মোল কী? সহজ উদাহরণ দাও',
  ],
  biology: [
    'সালোকসংশ্লেষণ ধাপগুলো সংক্ষেপে বলো',
    'ডিএনএ ও আরএনএ এর পার্থক্য',
    'রক্তের কাজ কী কী?',
  ],
};

function renderFormattedText(text: string): React.ReactNode {
  const lines = text.split('\n');
  return lines.map((line, lineIdx) => {
    const parts = line.split(/(\*\*[^*]+\*\*)/g);
    return (
      <React.Fragment key={lineIdx}>
        {parts.map((part, partIdx) => {
          if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
            return (
              <strong key={partIdx} className="font-semibold text-white">
                {part.slice(2, -2)}
              </strong>
            );
          }
          return <React.Fragment key={partIdx}>{part}</React.Fragment>;
        })}
        {lineIdx < lines.length - 1 ? '\n' : null}
      </React.Fragment>
    );
  });
}

function makeMessageId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export const FloatingAiHelper: React.FC = () => {
  const location = useLocation();
  const isAdminRoute = location.pathname.startsWith('/admin');

  const [isOpen, setIsOpen] = useState(false);
  const [subject, setSubject] = useState<SubjectId>('all');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const listEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (isOpen) {
      listEndRef.current?.scrollIntoView({ behavior: 'auto' });
    }
  }, [messages, isLoading, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const focusTimer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 80);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen]);

  if (isAdminRoute) {
    return null;
  }

  const sendMessage = async (rawText?: string) => {
    const trimmed = (rawText ?? input).trim();
    if (!trimmed || isLoading) return;

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const userMsg: ChatMessage = {
      id: makeMessageId(),
      role: 'user',
      content: trimmed.slice(0, 1500),
    };
    const assistantMsgId = makeMessageId();

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInput('');
    setErrorMsg(null);
    setIsLoading(true);

    let streamedText = '';
    let addedAssistantBubble = false;

    const appendChunk = (chunk: string) => {
      streamedText += chunk;
      if (!addedAssistantBubble) {
        addedAssistantBubble = true;
        setMessages((prev) => [
          ...prev,
          { id: assistantMsgId, role: 'assistant', content: streamedText },
        ]);
      } else {
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantMsgId ? { ...m, content: streamedText } : m))
        );
      }
    };

    try {
      const response = await fetch('/api/ai-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          subject,
          stream: true,
          messages: nextMessages.slice(-8).map((m) => ({
            role: m.role,
            content: m.content,
          })),
        }),
      });

      const contentType = response.headers.get('content-type') || '';

      if (contentType.includes('text/event-stream') && response.body) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const blocks = buffer.split('\n\n');
          buffer = blocks.pop() ?? '';

          for (const block of blocks) {
            const line = block
              .split('\n')
              .find((l) => l.startsWith('data:'));
            if (!line) continue;
            const jsonStr = line.slice(5).trim();
            if (!jsonStr) continue;
            try {
              const evt = JSON.parse(jsonStr) as {
                type?: string;
                text?: string;
                message?: string;
              };
              if (evt.type === 'delta' && typeof evt.text === 'string' && evt.text) {
                appendChunk(evt.text);
              } else if (evt.type === 'error') {
                throw new Error(evt.message || 'উত্তর আনতে সমস্যা হয়েছে।');
              }
            } catch (parseErr) {
              if (parseErr instanceof SyntaxError) continue;
              throw parseErr;
            }
          }
        }

        if (!streamedText.trim()) {
          throw new Error('কোনো উত্তর পাওয়া যায়নি। আবার চেষ্টা করুন।');
        }
        return;
      }

      if (!contentType.includes('application/json')) {
        // Fallback once to standard JSON mode in case a proxy rejects/buffers SSE streams
        const fallbackResponse = await fetch('/api/ai-assistant', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            subject,
            stream: false,
            messages: nextMessages.slice(-8).map((m) => ({
              role: m.role,
              content: m.content,
            })),
          }),
        });
        const fallbackType = fallbackResponse.headers.get('content-type') || '';
        if (!fallbackType.includes('application/json')) {
          throw new Error(
            `পাবলিশ করা সার্ভারে AI API পাওয়া যায়নি (HTTP ${fallbackResponse.status})। অনুগ্রহ করে নতুন করে Publish/Deploy করুন অথবা হোস্টিংয়ে GEMINI_API_KEY সেট করা আছে কিনা দেখুন।`
          );
        }
        const fallbackData = (await fallbackResponse.json()) as {
          ok?: boolean;
          reply?: string;
          message?: string;
        };
        if (!fallbackResponse.ok || !fallbackData.ok || !fallbackData.reply) {
          throw new Error(
            fallbackData.message || 'উত্তর আনতে সমস্যা হয়েছে। একটু পরে আবার চেষ্টা করুন।'
          );
        }
        appendChunk(fallbackData.reply);
        return;
      }

      const data = (await response.json()) as {
        ok?: boolean;
        reply?: string;
        message?: string;
      };

      if (!response.ok || !data.ok || !data.reply) {
        throw new Error(data.message || 'উত্তর আনতে সমস্যা হয়েছে। একটু পরে আবার চেষ্টা করুন।');
      }

      appendChunk(data.reply);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'ইন্টারনেট সংযোগ বা সার্ভারের সমস্যা হয়েছে। আবার চেষ্টা করুন।';
      setErrorMsg(message);
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
        setIsLoading(false);
      }
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void sendMessage();
    }
  };

  const handleReset = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsLoading(false);
    setMessages([]);
    setErrorMsg(null);
    setInput('');
    inputRef.current?.focus();
  };

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col items-end gap-3 sm:bottom-6 sm:right-6 font-bengali">
      {isOpen && (
        <section
          role="dialog"
          aria-label="স্টাডি AI সহায়ক"
          className="flex h-[500px] max-h-[calc(100dvh-8.5rem)] w-[calc(100vw-2rem)] sm:w-[368px] flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0D1525] shadow-2xl shadow-black/50"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-white/10 bg-[#0A1120] px-4 py-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#22D3EE]/30 bg-[#0B3D91]/40 text-[#22D3EE]">
                <Sparkles className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h2 className="truncate text-sm font-semibold text-white leading-tight">
                  AI সহায়ক
                </h2>
                <p className="truncate text-[11px] text-slate-400 leading-tight">
                  যেকোনো প্রশ্ন • বাংলা সহ সব ভাষায় দ্রুত উত্তর
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={handleReset}
                  title="নতুন কথোপকথন"
                  aria-label="নতুন কথোপকথন"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title="বন্ধ করুন"
                aria-label="বন্ধ করুন"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Subject bar */}
          <div className="flex items-center gap-1 border-b border-white/10 bg-[#0A1120]/60 px-3 py-2">
            {SUBJECT_OPTIONS.map((opt) => {
              const active = subject === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSubject(opt.id)}
                  className={`flex-1 whitespace-nowrap rounded-lg px-2 py-1 text-xs font-medium transition cursor-pointer ${
                    active
                      ? 'bg-[#0B3D91] text-white border border-[#22D3EE]/35'
                      : 'text-slate-400 border border-transparent hover:bg-white/5 hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Message area */}
          <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-3 bg-[#070B14]/40">
            {messages.length === 0 ? (
              <div className="flex h-full flex-col justify-center gap-3 py-2">
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5 text-center">
                  <BookOpen className="mx-auto mb-2 h-5 w-5 text-[#22D3EE]" />
                  <p className="text-sm font-medium text-white">
                    যেকোনো প্রশ্ন করতে পারো
                  </p>
                  <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                    পড়াশোনা, বিজ্ঞান, গণিত, ইংরেজি, সাধারণ জ্ঞান, অনুবাদ বা যেকোনো বিষয়ে বাংলা সহ সব ভাষায় দ্রুত উত্তর পাবে।
                  </p>
                </div>

                <div className="space-y-1.5">
                  <p className="px-1 text-[11px] font-medium text-slate-400">
                    দ্রুত প্রশ্ন:
                  </p>
                  {STARTER_PROMPTS[subject].map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void sendMessage(prompt)}
                      className="w-full rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-left text-xs text-slate-200 transition hover:border-[#22D3EE]/40 hover:bg-[#0B3D91]/25 cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[86%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed ${
                      msg.role === 'user'
                        ? 'rounded-br-sm bg-[#0B3D91] text-white'
                        : 'rounded-bl-sm border border-white/10 bg-[#111C31] text-slate-100'
                    }`}
                  >
                    {msg.role === 'assistant' ? renderFormattedText(msg.content) : msg.content}
                  </div>
                </div>
              ))
            )}

            {isLoading && messages[messages.length - 1]?.role !== 'assistant' && (
              <div className="flex justify-start">
                <div className="flex items-center gap-2 rounded-2xl rounded-bl-sm border border-white/10 bg-[#111C31] px-3.5 py-2.5 text-xs text-slate-300">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#22D3EE]" />
                  <span>দ্রুত উত্তর তৈরি হচ্ছে...</span>
                </div>
              </div>
            )}

            {errorMsg && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-400/25 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-200 leading-relaxed">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div ref={listEndRef} />
          </div>

          {/* Input composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage();
            }}
            className="border-t border-white/10 bg-[#0A1120] p-2.5"
          >
            <div className="flex items-end gap-2">
              <textarea
                ref={inputRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                maxLength={1500}
                placeholder="বাংলা বা যেকোনো ভাষায় প্রশ্ন লেখো..."
                className="max-h-24 min-h-[40px] flex-1 resize-none rounded-xl border border-white/10 bg-[#070B14] px-3 py-2.5 text-[13px] text-white placeholder:text-slate-500 focus:border-[#22D3EE]/60 focus:outline-none"
              />
              <button
                type="submit"
                disabled={isLoading || !input.trim()}
                aria-label="পাঠান"
                className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-xl bg-[#0B3D91] text-white transition hover:bg-[#124EB3] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
              >
                <Send className="h-4 w-4" />
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Floating bottom-right toggle button */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-label={isOpen ? 'AI সহায়ক বন্ধ করুন' : 'স্টাডি AI সহায়ক খুলুন'}
        className="flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-full border border-[#22D3EE]/40 bg-[#0D1525]/95 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-black/40 backdrop-blur-md transition hover:border-[#22D3EE] hover:bg-[#0B3D91] cursor-pointer"
      >
        {isOpen ? (
          <>
            <X className="h-4 w-4 text-[#22D3EE]" />
            <span>বন্ধ করুন</span>
          </>
        ) : (
          <>
            <Sparkles className="h-4 w-4 text-[#22D3EE]" />
            <span className="font-display tracking-wide">AI</span>
            <span className="text-xs font-medium text-slate-200">সহায়ক</span>
          </>
        )}
      </button>
    </div>
  );
};
