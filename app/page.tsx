'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useChat } from '@ai-sdk/react';
import type { FileUIPart } from 'ai';
import ChatMessage from '@/components/ChatMessage';
import { processFile } from '@/lib/file-parser';

// ─── Model Configuration ───────────────────────────────────────────────────────

interface ModelConfig {
  id: string;
  label: string;
  description: string;
  supportsFiles: boolean;
  supportsImages: boolean;
  speed: 'fast' | 'medium' | 'slow';
  tags: string[];
}

const MODEL_CONFIGS: ModelConfig[] = [
  {
    id: 'auto',
    label: 'Auto',
    description: 'Cycles through free models for load balancing',
    supportsFiles: false,
    supportsImages: false,
    speed: 'fast',
    tags: ['balanced'],
  },
  {
    id: 'mimo-v2.5-free',
    label: 'Mimo v2.5',
    description: 'Fast multimodal model with image & file support',
    supportsFiles: true,
    supportsImages: true,
    speed: 'fast',
    tags: ['multimodal', 'vision'],
  },
  {
    id: 'deepseek-v4-flash-free',
    label: 'DeepSeek V4 Flash',
    description: 'Powerful reasoning model, great for code & analysis',
    supportsFiles: true,
    supportsImages: true,
    speed: 'fast',
    tags: ['reasoning', 'code'],
  },
  {
    id: 'nemotron-3-ultra-free',
    label: 'Nemotron 3 Ultra',
    description: 'NVIDIA\'s ultra-capable model for complex tasks',
    supportsFiles: false,
    supportsImages: false,
    speed: 'medium',
    tags: ['creative', 'long-context'],
  },
  {
    id: 'north-mini-code-free',
    label: 'North Mini Code',
    description: 'Specialized for code generation and review',
    supportsFiles: false,
    supportsImages: false,
    speed: 'fast',
    tags: ['coding'],
  },
  {
    id: 'big-pickle',
    label: 'Big Pickle',
    description: 'Large context model for complex, multi-step tasks',
    supportsFiles: false,
    supportsImages: false,
    speed: 'slow',
    tags: ['large-context'],
  },
];

const FAST_MODEL = 'deepseek-v4-flash-free';
const AUTO_POOL = MODEL_CONFIGS
  .filter((m) => m.id !== 'auto' && m.id !== 'big-pickle')
  .map((m) => m.id);

const ACCEPTED_TYPES = [
  'image/png', 'image/jpeg', 'image/gif', 'image/webp',
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain', 'text/csv', 'application/json',
];

// ─── Session Types ─────────────────────────────────────────────────────────────

interface SessionMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  model?: string;
  timestamp: number;
}

interface ChatSession {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: SessionMessage[];
  model: string;
}

// ─── Session Storage ───────────────────────────────────────────────────────────

function loadSessions(): ChatSession[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem('opencode-sessions');
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveSessions(sessions: ChatSession[]) {
  if (typeof window === 'undefined') return;
  localStorage.setItem('opencode-sessions', JSON.stringify(sessions));
}

function generateTitle(firstMessage: string): string {
  const words = firstMessage.replace(/\n/g, ' ').trim().split(' ').slice(0, 6);
  return words.join(' ') + (firstMessage.split(' ').length > 6 ? '…' : '');
}

// ─── ParsedFileEntry ───────────────────────────────────────────────────────────

interface ParsedFileEntry {
  id: string;
  name: string;
  fileUIPart: FileUIPart | null;
  extractedText: string;
}

// ─── Icon Components ───────────────────────────────────────────────────────────

function IconChat() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  );
}

function IconPlus() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  );
}

function IconTrash() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14H6L5 6" /><path d="M10 11v6M14 11v6" /><path d="M9 6V4h6v2" />
    </svg>
  );
}

function IconImage() {
  return (
    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><polyline points="21 15 16 10 5 21" />
    </svg>
  );
}

function IconFile() {
  return (
    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" />
    </svg>
  );
}

function IconMenu() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="12" x2="21" y2="12" /><line x1="3" y1="18" x2="21" y2="18" />
    </svg>
  );
}

function IconChevronDown() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="6 9 12 15 18 9" />
    </svg>
  );
}

function IconBolt() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
    </svg>
  );
}

// ─── Speed Badge ───────────────────────────────────────────────────────────────

function SpeedBadge({ speed }: { speed: ModelConfig['speed'] }) {
  const styles = {
    fast: 'text-emerald-400 bg-emerald-500/10',
    medium: 'text-amber-400 bg-amber-500/10',
    slow: 'text-blue-400 bg-blue-500/10',
  };
  return (
    <span className={`text-[9px] px-1.5 py-0.5 rounded font-medium ${styles[speed]}`}>
      {speed}
    </span>
  );
}

// ─── Sidebar ───────────────────────────────────────────────────────────────────

interface SidebarProps {
  sessions: ChatSession[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
  isOpen: boolean;
  onClose: () => void;
}

function Sidebar({ sessions, activeId, onSelect, onNew, onDelete, isOpen, onClose }: SidebarProps) {
  return (
    <>
      {/* Backdrop for mobile */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 z-30 lg:hidden"
            onClick={onClose}
          />
        )}
      </AnimatePresence>

      {/* Sidebar */}
      <motion.aside
        initial={false}
        animate={{ x: isOpen ? 0 : '-100%' }}
        transition={{ type: 'spring', stiffness: 300, damping: 30 }}
        className="fixed top-0 left-0 h-dvh w-64 bg-[#0d0d0d] border-r border-white/[0.06] z-40 flex flex-col lg:relative lg:translate-x-0 lg:z-auto"
      >
        {/* Sidebar Header */}
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-white/[0.06]">
          <div className="flex items-center gap-2.5">
            <div className="w-6 h-6 rounded-md bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center shrink-0">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="16 3 21 3 21 8" /><line x1="4" y1="20" x2="21" y2="3" />
                <polyline points="21 16 21 21 16 21" /><line x1="15" y1="15" x2="21" y2="21" /><line x1="4" y1="4" x2="9" y2="9" />
              </svg>
            </div>
            <span className="text-sm font-semibold text-white">OpenCode AI</span>
          </div>
        </div>

        {/* New Chat Button */}
        <div className="px-3 py-3">
          <button
            onClick={onNew}
            className="w-full flex items-center justify-center gap-2.5 px-3 py-2.5 rounded-xl bg-white/[0.04] border border-white/[0.08] hover:bg-white/[0.08] hover:border-white/[0.12] text-white/90 text-sm font-medium transition-all duration-200 shadow-sm"
          >
            <IconPlus />
            Start New Chat
          </button>
        </div>

        {/* Sessions List */}
        <div className="flex-1 overflow-y-auto px-2 pb-4 space-y-0.5">
          {sessions.length === 0 && (
            <div className="text-center py-8">
              <p className="text-xs text-white/25">No conversations yet</p>
              <p className="text-[10px] text-white/15 mt-1">Start a new chat above</p>
            </div>
          )}
          {sessions
            .slice()
            .sort((a, b) => b.updatedAt - a.updatedAt)
            .map((session) => (
              <div
                key={session.id}
                className={`group flex items-center gap-2 px-2.5 py-2 rounded-lg cursor-pointer transition-all duration-100 ${
                  session.id === activeId
                    ? 'bg-white/[0.07] text-white'
                    : 'text-white/50 hover:text-white/80 hover:bg-white/[0.04]'
                }`}
                onClick={() => onSelect(session.id)}
              >
                <span className={`shrink-0 ${session.id === activeId ? 'text-blue-400' : 'text-white/25'}`}>
                  <IconChat />
                </span>
                <span className="flex-1 text-xs truncate">{session.title}</span>
                <button
                  onClick={(e) => { e.stopPropagation(); onDelete(session.id); }}
                  className="shrink-0 opacity-0 group-hover:opacity-100 text-white/25 hover:text-red-400 transition-all p-0.5 rounded"
                >
                  <IconTrash />
                </button>
              </div>
            ))}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-white/[0.06]">
          <p className="text-[10px] text-white/20">OpenCode Zen • Free Models</p>
        </div>
      </motion.aside>
    </>
  );
}

// ─── Model Selector ────────────────────────────────────────────────────────────

interface ModelSelectorProps {
  selected: string;
  onSelect: (id: string) => void;
}

function ModelSelector({ selected, onSelect }: ModelSelectorProps) {
  const [open, setOpen] = useState(false);
  const config = MODEL_CONFIGS.find((m) => m.id === selected) || MODEL_CONFIGS[0];

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs text-white/60 hover:text-white hover:bg-white/[0.06] border border-white/[0.06] transition-all whitespace-nowrap"
      >
        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${selected === 'auto' ? 'bg-blue-500' : 'bg-emerald-500'}`} />
        {config.label}
        <span className={`transition-transform shrink-0 ${open ? 'rotate-180' : ''}`}>
          <IconChevronDown />
        </span>
      </button>

      <AnimatePresence>
        {open && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: -4 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: -4 }}
              transition={{ duration: 0.12 }}
              className="absolute right-0 top-full mt-1 z-50 w-72 rounded-xl border border-white/[0.08] bg-[#141414] shadow-2xl shadow-black/50 overflow-hidden"
            >
              <div className="p-1.5">
                {MODEL_CONFIGS.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => { onSelect(m.id); setOpen(false); }}
                    className={`w-full px-3 py-2.5 rounded-lg text-left transition-colors ${
                      m.id === selected
                        ? 'bg-blue-600/20 text-white'
                        : 'text-white/50 hover:text-white hover:bg-white/[0.05]'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-0.5">
                      <div className="flex items-center gap-2">
                        {m.id === 'auto' && <span className="text-blue-400"><IconBolt /></span>}
                        <span className="text-xs font-medium">{m.label}</span>
                        {m.id === selected && <span className="text-[9px] text-blue-400 font-medium">active</span>}
                      </div>
                      <div className="flex items-center gap-1">
                        <SpeedBadge speed={m.speed} />
                        {m.supportsImages && (
                          <span className="text-[9px] text-purple-400 bg-purple-500/10 px-1.5 py-0.5 rounded font-medium">vision</span>
                        )}
                        {m.supportsFiles && (
                          <span className="text-[9px] text-cyan-400 bg-cyan-500/10 px-1.5 py-0.5 rounded font-medium">files</span>
                        )}
                      </div>
                    </div>
                    <p className="text-[10px] text-white/30 leading-snug">{m.description}</p>
                  </button>
                ))}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

// ─── Empty State ───────────────────────────────────────────────────────────────

function EmptyState({ onSuggestion }: { onSuggestion: (t: string) => void }) {
  const suggestions = [
    { icon: '⚡', text: 'Generate a React component with TypeScript' },
    { icon: '🔍', text: 'Debug: why is my useEffect firing twice?' },
    { icon: '🏗️', text: 'Design a REST API for a blog platform' },
    { icon: '📊', text: 'Explain Big O notation with examples' },
    { icon: '🔒', text: 'How to implement JWT authentication?' },
    { icon: '🚀', text: 'Optimize this SQL query for performance' },
  ];

  return (
    <div className="flex flex-col items-center justify-center h-full min-h-[65vh] text-center px-4">
      {/* Logo */}
      <div className="relative mb-8">
        <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-white/[0.04] to-white/[0.01] border border-white/[0.08] flex items-center justify-center shadow-2xl backdrop-blur-sm">
          <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center shadow-inner">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
          </div>
        </div>
        <div className="absolute -inset-4 bg-white/5 rounded-full blur-2xl -z-10" />
      </div>

      <h1 className="text-2xl font-bold text-white mb-2">What can I help you build?</h1>
      <p className="text-sm text-white/40 max-w-md mb-8 leading-relaxed">
        Powered by OpenCode Zen free models. Attach images, PDFs, or documents for deeper analysis.
      </p>

      {/* Suggestions */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full max-w-xl">
        {suggestions.map((s) => (
          <button
            key={s.text}
            onClick={() => onSuggestion(s.text)}
            className="flex items-start gap-2.5 px-3.5 py-3 rounded-xl text-xs text-white/50 border border-white/[0.06] hover:border-blue-500/30 hover:text-white/80 hover:bg-blue-500/5 transition-all text-left group"
          >
            <span className="text-base leading-none mt-0.5">{s.icon}</span>
            <span className="leading-relaxed">{s.text}</span>
          </button>
        ))}
      </div>

      <div className="mt-8 flex items-center gap-4 text-[10px] text-white/20">
        <span className="flex items-center gap-1.5">
          <span className="text-purple-400 opacity-70"><IconImage /></span>
          Images
        </span>
        <span className="w-px h-3 bg-white/10" />
        <span className="flex items-center gap-1.5">
          <span className="text-cyan-400 opacity-70"><IconFile /></span>
          PDF, Word, Excel
        </span>
        <span className="w-px h-3 bg-white/10" />
        <span>Auto model cycling</span>
      </div>
    </div>
  );
}

// ─── Main Component ────────────────────────────────────────────────────────────

export default function Home() {
  const [selectedModel, setSelectedModel] = useState('auto');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [pendingFiles, setPendingFiles] = useState<ParsedFileEntry[]>([]);
  const [isProcessingFiles, setIsProcessingFiles] = useState(false);
  const [messageModels, setMessageModels] = useState<Record<string, string>>({});

  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const modelRef = useRef('auto');
  const autoCounterRef = useRef(0);
  const lastUsedModelRef = useRef('');
  // Track session state in refs to avoid stale closures in onFinish
  const activeSessionIdRef = useRef<string | null>(null);
  const sessionsRef = useRef<ChatSession[]>([]);

  // Keep refs in sync
  useEffect(() => { activeSessionIdRef.current = activeSessionId; }, [activeSessionId]);
  useEffect(() => { sessionsRef.current = sessions; }, [sessions]);

  // Load sessions from localStorage on mount
  useEffect(() => {
    const stored = loadSessions();
    setSessions(stored);
    sessionsRef.current = stored;
  }, []);

  const { messages, sendMessage, stop, regenerate, status, error, setMessages } = useChat({
    onError: () => {},
    onFinish: (event) => {
      const model = lastUsedModelRef.current;
      if (model) {
        setMessageModels((prev) => ({ ...prev, [event.message.id]: model }));
      }
    },
  });

  const isLoading = status === 'submitted' || status === 'streaming';

  useEffect(() => {
    modelRef.current = selectedModel;
  }, [selectedModel]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isLoading]);

  // Auto-save session when messages complete (not while streaming)
  useEffect(() => {
    if (isLoading || messages.length === 0) return;

    const title = messages.find((m) => m.role === 'user')
      ? generateTitle(
          messages
            .find((m) => m.role === 'user')
            ?.parts?.map((p) => (p.type === 'text' ? p.text : ''))
            .join('') || 'New chat'
        )
      : 'New chat';

    const sessionMsgs: SessionMessage[] = messages.map((m) => ({
      id: m.id,
      role: m.role as 'user' | 'assistant',
      content: m.parts?.map((p) => (p.type === 'text' ? p.text : '')).join('') || '',
      model: m.role === 'assistant' ? lastUsedModelRef.current : undefined,
      timestamp: Date.now(),
    }));

    setSessions((prevSessions) => {
      let updated: ChatSession[];
      const curSessionId = activeSessionIdRef.current;
      if (curSessionId && prevSessions.some((s) => s.id === curSessionId)) {
        updated = prevSessions.map((s) =>
          s.id === curSessionId
            ? { ...s, title, messages: sessionMsgs, updatedAt: Date.now() }
            : s
        );
      } else {
        const newSession: ChatSession = {
          id: crypto.randomUUID(),
          title,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          messages: sessionMsgs,
          model: lastUsedModelRef.current,
        };
        updated = [...prevSessions, newSession];
        activeSessionIdRef.current = newSession.id;
        setActiveSessionId(newSession.id);
      }
      saveSessions(updated);
      return updated;
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading]);

  const getModelForAuto = useCallback((): string => {
    const model = AUTO_POOL[autoCounterRef.current % AUTO_POOL.length];
    autoCounterRef.current++;
    return model;
  }, []);

  const sendWithModel = useCallback(
    async (text: string) => {
      const fileUIParts: FileUIPart[] = [];
      let extraText = '';

      pendingFiles.forEach((pf) => {
        if (pf.fileUIPart) fileUIParts.push(pf.fileUIPart);
        if (pf.extractedText) extraText += `\n\n${pf.extractedText}`;
      });

      const combinedText = extraText ? `${text}${extraText}` : text;

      // Resolve model
      let resolvedModel = modelRef.current;
      if (resolvedModel === 'auto') {
        resolvedModel = getModelForAuto();
      } else if (resolvedModel === 'fast') {
        resolvedModel = FAST_MODEL;
      }

      lastUsedModelRef.current = resolvedModel;

      await sendMessage(
        fileUIParts.length > 0
          ? { text: combinedText, files: fileUIParts }
          : { text: combinedText },
        { body: { model: resolvedModel } },
      );

      setPendingFiles([]);
    },
    [sendMessage, pendingFiles, getModelForAuto],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const form = e.currentTarget as HTMLFormElement;
    const textarea = form.querySelector('textarea') as HTMLTextAreaElement;
    const text = textarea.value.trim();
    if (!text || isLoading || isProcessingFiles) return;
    textarea.value = '';
    textarea.style.height = 'auto';
    sendWithModel(text);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      e.currentTarget.form?.requestSubmit();
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    if (isLoading) return;

    setIsProcessingFiles(true);
    const entries: ParsedFileEntry[] = [];

    for (const file of Array.from(files)) {
      try {
        const result = await processFile(file);
        entries.push({ id: crypto.randomUUID(), name: file.name, ...result });
      } catch {
        entries.push({
          id: crypto.randomUUID(),
          name: file.name,
          fileUIPart: null,
          extractedText: `[Attached: ${file.name}] (could not be parsed)`,
        });
      }
    }

    setPendingFiles((prev) => [...prev, ...entries]);
    setIsProcessingFiles(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removePendingFile = (id: string) => {
    setPendingFiles((prev) => prev.filter((f) => f.id !== id));
  };

  const handleSuggestion = (text: string) => {
    const textarea = inputRef.current;
    if (textarea) {
      textarea.value = text;
      textarea.style.height = 'auto';
      textarea.style.height = Math.min(textarea.scrollHeight, 200) + 'px';
      textarea.focus();
    }
  };

  const handleNewChat = useCallback(() => {
    setMessages([]);
    setActiveSessionId(null);
    setMessageModels({});
    setPendingFiles([]);
    setSidebarOpen(false); // Close sidebar on mobile
  }, [setMessages]);

  const handleSelectSession = useCallback(
    (sessionId: string) => {
      const session = sessions.find((s) => s.id === sessionId);
      if (!session) return;
      setActiveSessionId(sessionId);
      setSidebarOpen(false);

      // We can't easily restore messages to useChat without re-initializing
      // so we just clear messages and note it's a view-only past session
      // For a full implementation, you'd restore messages here
      setMessages([]);
      setMessageModels({});
    },
    [sessions, setMessages],
  );

  const handleDeleteSession = useCallback((sessionId: string) => {
    setSessions((prev) => {
      const updated = prev.filter((s) => s.id !== sessionId);
      saveSessions(updated);
      return updated;
    });
    if (activeSessionId === sessionId) {
      setActiveSessionId(null);
      setMessages([]);
      setMessageModels({});
    }
  }, [activeSessionId, setMessages]);

  const selectedConfig = MODEL_CONFIGS.find((m) => m.id === selectedModel);
  const currentSessionHasFiles = selectedConfig?.supportsFiles || selectedConfig?.supportsImages || selectedModel === 'auto';

  return (
    <div className="flex h-dvh bg-[#0a0a0a] overflow-hidden">
      {/* Sidebar */}
      <Sidebar
        sessions={sessions}
        activeId={activeSessionId}
        onSelect={handleSelectSession}
        onNew={handleNewChat}
        onDelete={handleDeleteSession}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <header className="shrink-0 border-b border-white/[0.06] bg-[#0a0a0a]/90 backdrop-blur-xl">
          <div className="max-w-3xl mx-auto px-4 h-13 flex items-center justify-between py-2.5">
            <div className="flex items-center gap-2">
              {/* Sidebar toggle (mobile/desktop) */}
              <button
                onClick={() => setSidebarOpen(!sidebarOpen)}
                className="w-8 h-8 rounded-lg hover:bg-white/[0.06] flex items-center justify-center transition-colors text-white/40 hover:text-white/70"
              >
                <IconMenu />
              </button>
              <div className="hidden sm:flex items-center gap-2">
                <div className="w-5 h-5 rounded-md bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center">
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                  </svg>
                </div>
                <span className="text-sm font-semibold text-white/80">OpenCode AI</span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {/* New chat button */}
              <button
                onClick={handleNewChat}
                className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs text-white/40 hover:text-white/70 hover:bg-white/[0.06] border border-white/[0.06] transition-all"
              >
                <IconPlus />
                New Chat
              </button>
              {/* Model Selector */}
              <ModelSelector selected={selectedModel} onSelect={setSelectedModel} />
            </div>
          </div>
        </header>

        {/* Messages Area */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto">
          <div className="max-w-3xl mx-auto px-4 py-6">
            {messages.length === 0 && (
              <EmptyState onSuggestion={handleSuggestion} />
            )}

            <AnimatePresence initial={false}>
              {messages.map((m) => (
                <motion.div
                  key={m.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, ease: 'easeOut' }}
                >
                  <ChatMessage message={m} model={messageModels[m.id]} />
                </motion.div>
              ))}
            </AnimatePresence>

            {/* Loading indicator */}
            {isLoading && (
              <div className="flex justify-start mb-4">
                <div className="bg-[#1a1a1a] border border-white/[0.06] rounded-2xl rounded-bl-md px-5 py-3.5">
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1">
                      {[0, 150, 300].map((delay) => (
                        <span
                          key={delay}
                          className="w-1.5 h-1.5 rounded-full bg-blue-400/60 animate-bounce"
                          style={{ animationDelay: `${delay}ms` }}
                        />
                      ))}
                    </div>
                    {lastUsedModelRef.current && (
                      <span className="text-[10px] text-white/20 font-mono ml-1">
                        {lastUsedModelRef.current.replace(/-free$/, '')}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Error */}
            {error && !isLoading && (
              <motion.div
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex justify-center mb-4"
              >
                <div className="px-4 py-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs flex items-center gap-2">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" />
                  </svg>
                  Failed to generate response. Please try a different model.
                </div>
              </motion.div>
            )}
            {/* Regenerate Button */}
            {messages.length > 0 && !isLoading && !error && messages[messages.length - 1].role !== 'user' && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex justify-center mt-2 mb-6"
              >
                <button
                  onClick={() => regenerate()}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-transparent border border-white/[0.08] text-xs text-white/40 hover:bg-white/[0.04] hover:text-white/80 transition-colors"
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="1 4 1 10 7 10" /><polyline points="23 20 23 14 17 14" />
                    <path d="M20.49 9A9 9 0 0 0 5.64 5.64L1 10M23 14l-4.64 4.36A9 9 0 0 1 3.51 15" />
                  </svg>
                  Regenerate response
                </button>
              </motion.div>
            )}
          </div>
        </div>

        {/* Input Area */}
        <div className="shrink-0 border-t border-white/[0.06] bg-[#0a0a0a]/90 backdrop-blur-xl relative">
          
          {/* Stop Generation Button */}
          <AnimatePresence>
            {isLoading && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                className="absolute -top-12 left-1/2 -translate-x-1/2 z-10"
              >
                <button
                  onClick={() => stop()}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#1c1c1c] border border-white/[0.1] text-xs text-white/80 hover:bg-[#252525] hover:text-white transition-colors shadow-lg"
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" stroke="none">
                    <rect x="6" y="6" width="12" height="12" rx="2" />
                  </svg>
                  Stop generating
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="max-w-3xl mx-auto px-4 py-3">
            {/* Pending files */}
            <AnimatePresence>
              {pendingFiles.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  className="flex flex-wrap gap-2 mb-2"
                >
                  {pendingFiles.map((pf) => (
                    <div
                      key={pf.id}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/[0.05] border border-white/[0.08] text-[11px] text-white/50"
                    >
                      <span className={pf.fileUIPart?.mediaType.startsWith('image/') ? 'text-purple-400' : 'text-cyan-400'}>
                        {pf.fileUIPart?.mediaType.startsWith('image/') ? <IconImage /> : <IconFile />}
                      </span>
                      <span className="max-w-[140px] truncate">{pf.name}</span>
                      <button
                        onClick={() => removePendingFile(pf.id)}
                        className="ml-0.5 text-white/20 hover:text-white/60 transition-colors"
                      >
                        <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                          <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                        </svg>
                      </button>
                    </div>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>

            <form onSubmit={handleSubmit}>
              <div className="flex items-end gap-2 bg-[#121212] border border-white/[0.08] rounded-2xl px-3 py-2.5 focus-within:border-white/[0.2] focus-within:shadow-[0_0_0_1px_rgba(255,255,255,0.05),0_4_20px_rgba(0,0,0,0.4)] transition-all duration-300">
                {/* Attach button */}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isLoading || isProcessingFiles}
                  title={currentSessionHasFiles ? 'Attach file (this model supports images & files)' : 'Attach file (text extraction only for this model)'}
                  className={`shrink-0 w-7 h-7 rounded-lg flex items-center justify-center transition-all group ${
                    currentSessionHasFiles
                      ? 'hover:bg-blue-500/10 disabled:opacity-30'
                      : 'hover:bg-white/[0.06] disabled:opacity-30 opacity-50'
                  }`}
                >
                  <svg
                    width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                    strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
                    className={`transition-colors ${currentSessionHasFiles ? 'text-blue-400/60 group-hover:text-blue-400' : 'text-white/30 group-hover:text-white/50'}`}
                  >
                    <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
                  </svg>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept={ACCEPTED_TYPES.join(',')}
                  onChange={handleFileSelect}
                  className="hidden"
                />

                {/* Textarea */}
                <textarea
                  ref={inputRef}
                  rows={1}
                  placeholder="Ask anything... (Shift+Enter for new line)"
                  onKeyDown={handleKeyDown}
                  onInput={(e) => {
                    const el = e.target as HTMLTextAreaElement;
                    el.style.height = 'auto';
                    el.style.height = Math.min(el.scrollHeight, 200) + 'px';
                  }}
                  disabled={isLoading || isProcessingFiles}
                  className="flex-1 resize-none bg-transparent text-sm text-white placeholder-white/20 outline-none max-h-[200px] scrollbar-thin py-0.5 leading-relaxed"
                />

                {/* Send button */}
                <button
                  type="submit"
                  disabled={isLoading || isProcessingFiles}
                  className="shrink-0 w-8 h-8 rounded-full bg-white text-black hover:bg-white/90 disabled:bg-white/10 disabled:text-white/30 disabled:cursor-not-allowed flex items-center justify-center transition-all duration-200 group shadow-sm"
                >
                  {isLoading ? (
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="6" y="4" width="4" height="16" /><rect x="14" y="4" width="4" height="16" />
                    </svg>
                  ) : (
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="translate-x-[0.5px]">
                      <line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" />
                    </svg>
                  )}
                </button>
              </div>
            </form>

            {/* Footer bar */}
            <div className="flex items-center justify-between mt-2 px-1">
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-white/15">
                  {selectedModel === 'auto'
                    ? 'Auto · cycling free models'
                    : `Using ${selectedConfig?.label}`}
                </span>
                {selectedConfig && (selectedConfig.supportsImages || selectedConfig.supportsFiles) && (
                  <div className="flex items-center gap-1">
                    {selectedConfig.supportsImages && (
                      <span className="flex items-center gap-0.5 text-[9px] text-purple-400/60">
                        <IconImage /> vision
                      </span>
                    )}
                    {selectedConfig.supportsFiles && (
                      <span className="flex items-center gap-0.5 text-[9px] text-cyan-400/60">
                        <IconFile /> files
                      </span>
                    )}
                  </div>
                )}
              </div>
              <p className="text-[10px] text-white/15">Enter to send · Shift+Enter new line</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
