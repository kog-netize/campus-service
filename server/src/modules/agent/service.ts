import { config } from '../../config.js';
import { SYSTEM_PROMPT } from './prompt.js';
import { TOOL_DEFINITIONS, executeTool, type ToolContext } from './tools.js';

/** 智能体错误：区分"未配置"与"上游调用失败"，便于前端给出可操作提示 */
export class AgentError extends Error {
  constructor(public code: string, message: string) {
    super(message);
    this.name = 'AgentError';
  }
}

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface LlmMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  tool_calls?: {
    id: string;
    type: 'function';
    function: { name: string; arguments: string };
  }[];
  tool_call_id?: string;
}

export interface ToolTrace {
  name: string;
  arguments: Record<string, unknown>;
  result: unknown;
}

export interface AgentReply {
  answer: string;
  toolCalls: ToolTrace[];
  model: string;
  usage: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
  rounds: number;
}

const MAX_ROUNDS = 5;          // 最多 5 轮推理，防止工具循环失控
const MAX_HISTORY = 10;        // 最多带 10 条历史消息
const REQUEST_TIMEOUT_MS = 45_000;

async function callLlm(messages: LlmMessage[]): Promise<{
  message: LlmMessage;
  model: string;
  usage: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
}> {
  if (!config.DEEPSEEK_API_KEY) {
    throw new AgentError('AGENT_NOT_CONFIGURED', '智能体未配置大模型密钥，请联系管理员设置 DEEPSEEK_API_KEY');
  }

  let resp: Response;
  try {
    resp = await fetch(`${config.DEEPSEEK_BASE_URL.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.DEEPSEEK_API_KEY}`,
      },
      body: JSON.stringify({
        model: config.DEEPSEEK_MODEL,
        messages,
        tools: TOOL_DEFINITIONS,
        tool_choice: 'auto',
        temperature: 0.3,
        max_tokens: 900,
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (e) {
    throw new AgentError('AGENT_UPSTREAM_ERROR', `大模型请求失败：${(e as Error).message}`);
  }

  const raw = await resp.text();
  if (!resp.ok) {
    let detail = raw.slice(0, 200);
    try { detail = JSON.parse(raw)?.error?.message ?? detail; } catch { /* 保留原文 */ }
    throw new AgentError('AGENT_UPSTREAM_ERROR', `大模型返回 ${resp.status}：${detail}`);
  }

  let data: {
    model?: string;
    choices?: { message: LlmMessage }[];
    usage?: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
  };
  try {
    data = JSON.parse(raw);
  } catch {
    throw new AgentError('AGENT_UPSTREAM_ERROR', '大模型返回内容无法解析');
  }
  const message = data.choices?.[0]?.message;
  if (!message) throw new AgentError('AGENT_UPSTREAM_ERROR', '大模型未返回消息');

  return {
    message,
    model: data.model ?? config.DEEPSEEK_MODEL,
    usage: data.usage ?? { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
  };
}

/**
 * 智能体主流程：ReAct 风格的多步推理循环
 * 用户问题 → 大模型决定是否调用工具 → 执行工具 → 结果回灌 → 再次推理 → 最终回答
 */
export async function chat(
  message: string,
  history: ChatMessage[],
  ctx: ToolContext,
): Promise<AgentReply> {
  const messages: LlmMessage[] = [
    { role: 'system', content: SYSTEM_PROMPT },
    ...history.slice(-MAX_HISTORY).map((m) => ({ role: m.role, content: m.content.slice(0, 1000) })),
    { role: 'user', content: message },
  ];

  const toolCalls: ToolTrace[] = [];
  const usage = { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 };
  let model = config.DEEPSEEK_MODEL;
  let rounds = 0;

  for (let i = 0; i < MAX_ROUNDS; i++) {
    rounds++;
    const { message: reply, model: usedModel, usage: u } = await callLlm(messages);
    model = usedModel;
    usage.prompt_tokens += u.prompt_tokens;
    usage.completion_tokens += u.completion_tokens;
    usage.total_tokens += u.total_tokens;

    const calls = reply.tool_calls ?? [];
    if (calls.length === 0) {
      return { answer: reply.content?.trim() || '（模型未返回文本回答）', toolCalls, model, usage, rounds };
    }

    // 把助手的 tool_calls 消息原样加入上下文
    messages.push({ role: 'assistant', content: reply.content ?? '', tool_calls: calls });

    for (const call of calls) {
      let args: Record<string, unknown> = {};
      try { args = JSON.parse(call.function.arguments || '{}'); } catch { /* 使用空参数 */ }
      let result: unknown;
      try {
        result = await executeTool(call.function.name, args, ctx);
      } catch (e) {
        result = { 错误: `工具执行失败：${(e as Error).message}` };
      }
      toolCalls.push({ name: call.function.name, arguments: args, result });
      messages.push({
        role: 'tool',
        tool_call_id: call.id,
        content: JSON.stringify(result),
      });
    }
  }

  throw new AgentError('AGENT_MAX_ROUNDS', '推理轮次超过上限，请简化问题后重试');
}
