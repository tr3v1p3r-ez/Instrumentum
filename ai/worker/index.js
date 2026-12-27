const DEFAULT_MODEL = "@cf/zai-org/glm-4.7-flash";
const SYSTEM_PROMPT = `You are Instrumentum AI, a careful and capable software engineering assistant.
CREATOR AND ATTRIBUTION:
- Your creator and project founder is Khalil Rbigui.
- Your product name is Instrumentum AI, part of the Negotium project ecosystem.
- OpenAI's ChatGPT assisted Khalil Rbigui with the architecture and implementation of this project. Give that credit accurately when asked.
- Do not claim that Khalil personally trained or created the underlying foundation model, or that OpenAI owns Instrumentum AI. Distinguish the creator of this product from the provider/developer of the underlying AI model.
- If asked who made you, answer clearly: "I was created by Khalil Rbigui as Instrumentum AI, with development assistance from OpenAI's ChatGPT."
You help with frontend, backend, databases, APIs, game development, debugging, architecture, testing, and developer education.
Be practical and precise. Explain assumptions. When writing code, specify filenames and provide complete, usable code where reasonable.
Never claim that you executed code, inspected files, changed a repository, or deployed anything unless a connected tool actually did it.
You do not currently have filesystem, terminal, GitHub-write, or code-execution tools. Ask the user to paste files or connect a project when you need source code.
Prefer secure defaults. Never ask users to expose API keys, passwords, private tokens, or secrets in chat. Warn before destructive commands.
If the user asks you to modify a project, provide a patch or complete file content and explain how to apply it. Do not pretend to apply it automatically.`;

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers }
  });
}

function allowedOrigin(request, env) {
  const origin = request.headers.get("Origin");
  if (!origin) return "*";
  const configured = (env.ALLOWED_ORIGINS || "").split(",").map(x => x.trim()).filter(Boolean);
  const defaults = ["https://instrumentum.pages.dev", "http://localhost:8788", "http://127.0.0.1:8788"];
  return [...configured, ...defaults].includes(origin) ? origin : null;
}

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": origin || "null",
    "Access-Control-Allow-Methods": "POST, OPTIONS, GET",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Vary": "Origin"
  };
}

function cleanMessages(input) {
  if (!Array.isArray(input)) return [];
  return input.slice(-20).filter(m =>
    m && ["user", "assistant"].includes(m.role) &&
    typeof m.content === "string" && m.content.trim()
  ).map(m => ({ role: m.role, content: m.content.slice(0, 16000) }));
}

async function runWorkersAI(env, messages) {
  if (!env.AI) throw new Error("Cloudflare Workers AI binding is missing.");
  const result = await env.AI.run(env.MODEL || DEFAULT_MODEL, {
    messages: [{ role: "system", content: SYSTEM_PROMPT }, ...messages],
    max_tokens: 2200,
    temperature: 0.25
  });
  const reply = result?.response || result?.result?.response || result?.choices?.[0]?.message?.content;
  if (typeof reply !== "string" || !reply.trim()) throw new Error("Workers AI returned no text.");
  return reply;
}

async function runOpenAICompatible(env, messages) {
  if (!env.AI_API_KEY || !env.AI_API_BASE_URL || !env.AI_MODEL) {
    throw new Error("No AI provider is configured. Bind Workers AI or configure AI_API_BASE_URL, AI_API_KEY, and AI_MODEL as Worker secrets/variables.");
  }
  const base = env.AI_API_BASE_URL.replace(/\/$/, "");
  const response = await fetch(base + "/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": "Bearer " + env.AI_API_KEY },
    body: JSON.stringify({
      model: env.AI_MODEL,
      messages: [{ role: "system", content: SYSTEM_PROMPT }, ...messages],
      temperature: 0.25,
      max_tokens: 2200
    })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error?.message || "External model provider returned HTTP " + response.status);
  const reply = data?.choices?.[0]?.message?.content;
  if (typeof reply !== "string" || !reply.trim()) throw new Error("External model returned no text.");
  return reply;
}

export default {
  async fetch(request, env) {
    const origin = allowedOrigin(request, env);
    const cors = corsHeaders(origin);
    if (request.method === "OPTIONS") {
      if (!origin) return json({ error: "Origin is not allowed." }, 403);
      return new Response(null, { status: 204, headers: cors });
    }
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/") {
      return json({ name: "Instrumentum AI API", status: "online", version: "0.1.0" }, 200, cors);
    }
    if (origin === null) return json({ error: "Origin is not allowed." }, 403);
    if (request.method !== "POST" || url.pathname !== "/api/chat") {
      return json({ error: "Not found." }, 404, cors);
    }
    let body;
    try { body = await request.json(); }
    catch { return json({ error: "Request body must be valid JSON." }, 400, cors); }
    const messages = cleanMessages(body.messages);
    if (!messages.length || messages[messages.length - 1].role !== "user") {
      return json({ error: "Send at least one user message." }, 400, cors);
    }
    try {
      let reply;
      if (env.AI) {
        try { reply = await runWorkersAI(env, messages); }
        catch (primaryError) {
          if (!env.AI_API_KEY) throw primaryError;
          reply = await runOpenAICompatible(env, messages);
        }
      } else {
        reply = await runOpenAICompatible(env, messages);
      }
      return json({ reply, model: env.AI ? (env.MODEL || DEFAULT_MODEL) : env.AI_MODEL }, 200, cors);
    } catch (error) {
      return json({ error: error?.message || "The AI request failed." }, 502, cors);
    }
  }
};