'use client';

import { memo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import CodeBlock from './CodeBlock';
import type { UIMessage } from 'ai';

interface ChatMessageProps {
  message: UIMessage;
  model?: string;
}

function BlockWrapper({ color, children }: { color: string; children: React.ReactNode }) {
  return (
    <div className={`relative pl-3.5 my-2 border-l-2 ${color}`}>
      {children}
    </div>
  );
}

const MODEL_COLORS: Record<string, string> = {
  'mimo-v2.5': 'text-purple-400',
  'deepseek-v4-flash': 'text-cyan-400',
  'nemotron-3-ultra': 'text-emerald-400',
  'north-mini-code': 'text-amber-400',
  'big-pickle': 'text-pink-400',
};

function getModelColor(shortModel: string): string {
  for (const [key, color] of Object.entries(MODEL_COLORS)) {
    if (shortModel.includes(key.split('-')[0])) return color;
  }
  return 'text-blue-400';
}

function ChatMessageInner({ message, model }: ChatMessageProps) {
  const isUser = message.role === 'user';
  const shortModel = model?.replace(/-free$/, '');
  const modelColor = shortModel ? getModelColor(shortModel) : 'text-blue-400';

  // Extract parts
  const textParts = message.parts?.filter((p) => p.type === 'text') || [];
  const fileParts = message.parts?.filter((p) => p.type === 'file') || [];
  const text = textParts.map((p) => (p.type === 'text' ? p.text : '')).join('');

  return (
    <div className={`flex ${isUser ? 'justify-end' : 'justify-start'} mb-5`}>
      {/* AI Avatar */}
      {!isUser && (
        <div className="shrink-0 w-7 h-7 rounded-lg bg-gradient-to-br from-blue-500/20 to-purple-600/20 border border-white/[0.06] flex items-center justify-center mr-2.5 mt-0.5">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-blue-400">
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          </svg>
        </div>
      )}

      <div
        className={`max-w-[88%] sm:max-w-[80%] rounded-2xl px-4 py-3 ${
          isUser
            ? 'bg-[#1a1a1a] border border-white/[0.04] text-white/90 rounded-br-sm shadow-[0_2px_10px_rgba(0,0,0,0.2)]'
            : 'bg-transparent text-white/90'
        }`}
      >
        {isUser ? (
          <>
            {/* Image attachments for user */}
            {fileParts.filter((p) => p.type === 'file' && 'mediaType' in p && (p as { mediaType?: string }).mediaType?.startsWith('image/')).map((p, i) => {
              const fp = p as { type: 'file'; url: string; mediaType?: string; filename?: string };
              return (
                <img
                  key={i}
                  src={fp.url}
                  alt={fp.filename || 'attached image'}
                  className="max-w-full rounded-lg mb-2 max-h-48 object-contain"
                />
              );
            })}
            <p className="text-sm leading-relaxed whitespace-pre-wrap">{text}</p>
          </>
        ) : (
          <>
            {/* Model badge */}
            {model && (
              <div className="flex items-center gap-1.5 mb-2.5 pb-2 border-b border-white/[0.05]">
                <span className="w-1.5 h-1.5 rounded-full bg-current shrink-0 opacity-70" style={{ color: 'inherit' }} />
                <span className={`text-[10px] font-mono font-medium tracking-wider ${modelColor}`}>
                  {shortModel}
                </span>
              </div>
            )}

            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              components={{
                p({ children }) {
                  return (
                    <p className="leading-relaxed text-[13.5px] text-white/85 my-1.5 first:mt-0 last:mb-0">
                      {children}
                    </p>
                  );
                },
                h1({ children }) {
                  return <h1 className="text-base font-bold text-white mt-3 mb-1.5 first:mt-0">{children}</h1>;
                },
                h2({ children }) {
                  return <h2 className="text-[15px] font-bold text-white mt-3 mb-1.5 first:mt-0">{children}</h2>;
                },
                h3({ children }) {
                  return <h3 className="text-sm font-semibold text-white/90 mt-2.5 mb-1 first:mt-0">{children}</h3>;
                },
                h4({ children }) {
                  return <h4 className="text-[13px] font-semibold text-white/80 mt-2 mb-1 first:mt-0">{children}</h4>;
                },
                ul({ children }) {
                  return (
                    <BlockWrapper color="border-blue-500/30">
                      <ul className="space-y-1 list-disc pl-5 text-[13px] text-white/80">{children}</ul>
                    </BlockWrapper>
                  );
                },
                ol({ children }) {
                  return (
                    <BlockWrapper color="border-blue-500/30">
                      <ol className="space-y-1 list-decimal pl-5 text-[13px] text-white/80">{children}</ol>
                    </BlockWrapper>
                  );
                },
                li({ children }) {
                  return <li className="leading-relaxed">{children}</li>;
                },
                blockquote({ children }) {
                  return (
                    <BlockWrapper color="border-purple-500/50">
                      <blockquote className="text-white/55 italic text-[13px]">{children}</blockquote>
                    </BlockWrapper>
                  );
                },
                code({ className, children, ...props }) {
                  const match = /language-(\w+)/.exec(className || '');
                  const codeString = String(children).replace(/\n$/, '');
                  if (match) {
                    return <CodeBlock language={match[1]} code={codeString} />;
                  }
                  return (
                    <code
                      className="px-1.5 py-0.5 rounded-md bg-white/[0.07] text-[12.5px] font-mono text-blue-300/90 border border-white/[0.06]"
                      {...props}
                    >
                      {children}
                    </code>
                  );
                },
                pre({ children }) {
                  return <>{children}</>;
                },
                a({ href, children }) {
                  return (
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-400 hover:text-blue-300 underline underline-offset-2 decoration-blue-500/40 hover:decoration-blue-400 transition-colors"
                    >
                      {children}
                    </a>
                  );
                },
                strong({ children }) {
                  return <strong className="font-semibold text-white">{children}</strong>;
                },
                em({ children }) {
                  return <em className="italic text-white/70">{children}</em>;
                },
                table({ children }) {
                  return (
                    <div className="overflow-x-auto my-3 rounded-lg border border-white/[0.07]">
                      <table className="min-w-full border-collapse text-[12.5px]">
                        {children}
                      </table>
                    </div>
                  );
                },
                th({ children }) {
                  return (
                    <th className="px-3 py-2 bg-white/[0.04] font-semibold text-left text-white/70 border-b border-white/[0.07]">
                      {children}
                    </th>
                  );
                },
                td({ children }) {
                  return <td className="px-3 py-2 text-white/60 border-b border-white/[0.04]">{children}</td>;
                },
                hr() {
                  return <hr className="my-4 border-white/[0.07]" />;
                },
              }}
            >
              {text}
            </ReactMarkdown>
          </>
        )}
      </div>

      {/* User Avatar */}
      {isUser && (
        <div className="shrink-0 w-7 h-7 rounded-full bg-white/[0.08] border border-white/[0.1] flex items-center justify-center ml-2.5 mt-0.5">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="opacity-80">
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" />
          </svg>
        </div>
      )}
    </div>
  );
}

export default memo(ChatMessageInner);
