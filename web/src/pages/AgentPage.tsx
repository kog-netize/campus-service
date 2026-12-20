import { useEffect, useRef, useState } from 'react';
import { chatWithAgent, type AgentToolCall, type ChatTurn } from '../api/queries';

interface Message {
  role: 'user' | 'assistant';
  content: string;
  toolCalls?: AgentToolCall[];
  meta?: string;
}

const TOOL_LABELS: Record<string, string> = {
  get_current_context: '获取当前日期与教学周',
  query_schedule: '查询我的课表',
  query_empty_classrooms: '查询空教室',
};

const QUICK_ASKS = [
  '我周三有哪些课？',
  '今天下午我有课吗？',
  '周一第3节有哪些空教室？',
  '我这周哪天课最多？',
  '周三第5节没课的话去哪自习？',
];

/** 极简 Markdown 渲染：支持 **粗体** 与 "- " 列表，不使用 innerHTML */
function RichText({ text }: { text: string }) {
  const renderInline = (line: string): React.ReactNode[] => {
    const parts = line.split(/(\*\*[^*]+\*\*)/g);
    return parts.map((p, i) =>
      p.startsWith('**') && p.endsWith('**')
        ? <strong key={i}>{p.slice(2, -2)}</strong>
        : <span key={i}>{p}</span>,
    );
  };
  return (
    <div className="msg-text">
      {text.split('\n').map((line, i) => (
        <div key={i} className={line.trim().startsWith('- ') ? 'msg-li' : 'msg-line'}>
          {line.trim().startsWith('- ') ? '• ' : ''}{renderInline(line.replace(/^\s*-\s/, ''))}
        </div>
      ))}
    </div>
  );
}

function ToolBadge({ call }: { call: AgentToolCall }) {
  return (
    <details className="tool-trace">
      <summary>
        <span className="tool-dot" />
        {TOOL_LABELS[call.name] ?? call.name}
        <code>{JSON.stringify(call.arguments)}</code>
      </summary>
      <pre>{JSON.stringify(call.result, null, 2)}</pre>
    </details>
  );
}

export default function AgentPage() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages, loading]);

  const send = async (text?: string) => {
    const content = (text ?? input).trim();
    if (!content || loading) return;
    setError('');
    const history: ChatTurn[] = messages.map((m) => ({ role: m.role, content: m.content }));
    setMessages((prev) => [...prev, { role: 'user', content }]);
    setInput('');
    setLoading(true);
    try {
      const reply = await chatWithAgent(content, history);
      setMessages((prev) => [...prev, {
        role: 'assistant',
        content: reply.answer,
        toolCalls: reply.toolCalls,
        meta: `${reply.model} · ${reply.rounds} 轮推理 · ${reply.usage.total_tokens} tokens`,
      }]);
    } catch (e) {
      setError((e as Error).message);
      setMessages((prev) => prev.slice(0, -1)); // 失败时撤回用户消息，便于重试
      setInput(content);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="agent-page">
      <div className="page-head">
        <div>
          <h2>智能助手</h2>
          <p className="subtitle">用自然语言问课表、空教室，助手会自主调用工具查数据后回答</p>
        </div>
        <span className="term-badge">大模型驱动 · 工具调用</span>
      </div>

      <div className="agent-card">
        {messages.length === 0 && (
          <div className="agent-welcome">
            <div className="agent-avatar">AI</div>
            <h3>你好，我是校园服务智能助手</h3>
            <p className="muted">我可以查课表、找空教室、按教学周和星期筛选，还能结合两者给你推荐自习地点。</p>
            <div className="quick-asks">
              {QUICK_ASKS.map((q) => (
                <button key={q} className="quick-ask" onClick={() => send(q)}>{q}</button>
              ))}
            </div>
          </div>
        )}

        <div className="msg-list">
          {messages.map((m, i) => (
            <div key={i} className={`msg-row ${m.role}`}>
              {m.role === 'assistant' && <div className="msg-avatar">AI</div>}
              <div className="msg-bubble">
                <RichText text={m.content} />
                {m.toolCalls && m.toolCalls.length > 0 && (
                  <div className="tool-traces">
                    <div className="tool-traces-title">调用了 {m.toolCalls.length} 个工具</div>
                    {m.toolCalls.map((c, j) => <ToolBadge key={j} call={c} />)}
                  </div>
                )}
                {m.meta && <div className="msg-meta">{m.meta}</div>}
              </div>
            </div>
          ))}
          {loading && (
            <div className="msg-row assistant">
              <div className="msg-avatar">AI</div>
              <div className="msg-bubble"><div className="typing">正在思考并调用工具…</div></div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {error && <div className="alert error">{error}</div>}

        <div className="agent-input-row">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
            }}
            placeholder="例如：我周三下午有课吗？没课的话去哪自习？"
            rows={2}
            disabled={loading}
          />
          <button className="btn-primary" onClick={() => send()} disabled={loading || !input.trim()}>
            {loading ? '思考中…' : '发送'}
          </button>
        </div>
        <div className="agent-foot muted">
          回答由大语言模型结合实时工具查询生成，课程与教室信息以工具返回为准；如有疑问请到「我的课表」核对。
        </div>
      </div>
    </div>
  );
}
