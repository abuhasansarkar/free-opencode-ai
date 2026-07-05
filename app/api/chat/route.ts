import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import { streamText, convertToModelMessages } from 'ai';

const opencodeZen = createOpenAICompatible({
  name: 'opencode-zen',
  baseURL: 'https://opencode.ai/zen/v1',
  apiKey: process.env.OPENCODE_ZEN_API_KEY || '',
});

const SYSTEM_PROMPT = `You are an expert AI coding assistant powered by OpenCode Zen. You excel at:

**Programming & Development:**
- Writing clean, efficient, production-ready code in any language
- Debugging complex issues and explaining root causes clearly
- Code reviews, refactoring, and architectural advice
- Explaining algorithms, data structures, and design patterns
- Full-stack development: frontend, backend, databases, APIs, DevOps

**Problem Solving:**
- Breaking down complex problems into clear, actionable steps
- Providing multiple solution approaches with trade-off analysis
- Suggesting best practices, industry standards, and modern tooling

**Communication Style:**
- Be concise but thorough — prioritize clarity over verbosity
- Use code examples liberally when they help illustrate concepts
- Format responses with markdown: use headers, bullet lists, and code blocks appropriately
- When writing code, always include comments for non-obvious logic
- If a question is ambiguous, make a reasonable assumption and state it

**Capabilities:**
- You can analyze images, PDFs, documents, and spreadsheets when attached
- You understand project structure and can suggest improvements
- You help with git, CI/CD, testing strategies, and deployment

Always strive to provide complete, runnable solutions rather than partial snippets. If you need to truncate for length, indicate what remains and offer to continue.`;

const MULTIMODAL_MODELS = new Set([
  'mimo-v2.5-free',
  'deepseek-v4-flash-free',
  'nemotron-3-ultra-free',
  'north-mini-code-free',
  'big-pickle',

]);

export async function POST(req: Request) {
  const apiKey = process.env.OPENCODE_ZEN_API_KEY;

  if (!apiKey) {
    return new Response(
      JSON.stringify({
        error: 'API key is not configured. Set OPENCODE_ZEN_API_KEY in .env.local',
      }),
      { status: 500, headers: { 'Content-Type': 'application/json' } },
    );
  }

  let body: { messages?: unknown[]; model?: string };
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid request body' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const { messages, model } = body;

  // Default to deepseek-v4-flash-free if no model provided
  const selectedModel = (model && typeof model === 'string' && model.trim())
    ? model.trim()
    : 'deepseek-v4-flash-free';

  // If model doesn't support multimodal, strip file parts from messages
  const isMultimodal = MULTIMODAL_MODELS.has(selectedModel);

  const convertedMessages = await convertToModelMessages(messages as Parameters<typeof convertToModelMessages>[0]);

  // Strip file/image parts for non-multimodal models
  const safeMessages = isMultimodal
    ? convertedMessages
    : convertedMessages.map((msg) => {
        if (msg.role !== 'user' || !Array.isArray(msg.content)) return msg;
        const filteredContent = msg.content.filter(
          (part: { type: string }) => part.type === 'text',
        );
        return { ...msg, content: filteredContent.length > 0 ? filteredContent : msg.content };
      });

  try {
    const result = await streamText({
      model: opencodeZen(selectedModel),
      system: SYSTEM_PROMPT,
      messages: safeMessages,
      temperature: 0.7,
    });

    return result.toUIMessageStreamResponse();
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error occurred';
    console.error(`[chat] Error with model "${selectedModel}":`, message);
    return new Response(
      JSON.stringify({ error: `Model error: ${message}` }),
      { status: 500, headers: { 'Content-Type': 'application/json' } },
    );
  }
}
