# Instrumentum AI

A lightweight coding-assistant workspace inside the Instrumentum website.

## Current version: 0.1

- Static chat interface at `/ai/`
- Cloudflare Worker chat API
- Cloudflare Workers AI as the default model runtime
- Optional OpenAI-compatible provider fallback using Worker-side secrets
- Conversation context held in browser memory for the current tab/session
- No API keys stored in frontend code

## Architecture

```
Browser: /ai/index.html
       |
       | POST /api/chat
       v
Cloudflare Worker: instrumentum-ai-api
       |
       +-- Workers AI binding (default)
       |
       +-- Optional OpenAI-compatible API fallback
```

## Deploy the frontend

The existing Instrumentum site is a static website. This feature is in the `ai/` directory and does not replace the root `index.html`.

Deploy the existing Pages project as usual. The UI will be available at:

`https://instrumentum.pages.dev/ai/`

## Deploy the Worker

From this directory:

```bash
cd ai/worker
npx wrangler deploy --config wrangler.jsonc
```

The Worker config binds Cloudflare Workers AI. Check the current Workers AI model catalog and account limits before relying on a model ID.

After deployment, open `/ai/`, select **Model settings**, and paste the Worker URL, for example:

`https://instrumentum-ai-api.YOUR-SUBDOMAIN.workers.dev`

## Optional hybrid provider

Workers AI is the default. To enable an OpenAI-compatible provider fallback, configure these on the Worker (never in browser JavaScript):

```bash
npx wrangler secret put AI_API_KEY --config wrangler.jsonc
```

Add variables in the Cloudflare Worker dashboard:

- `AI_API_BASE_URL`: provider's OpenAI-compatible API base URL
- `AI_MODEL`: exact model name supported by that provider

The Worker only tries the external provider when Workers AI fails and an API key is configured.

## Security and current limitations

- The browser talks only to the Worker; provider secrets stay server-side.
- Configure `ALLOWED_ORIGINS` for the exact frontend origin if using a custom domain.
- The current agent cannot read repositories, edit files, run terminal commands, or execute generated code. It must not claim otherwise.
- Do not expose the Worker publicly without reviewing rate limits, usage limits, and abuse controls.
- No persistent server-side chat memory, D1 database, RAG, Vectorize, GitHub tools, or execution sandbox is connected yet.
- Treat generated code as untrusted until reviewed and tested.

## Roadmap

1. Connect and verify chat model.
2. Add streaming responses and provider/model selection.
3. Add project upload and read-only repository context.
4. Add patch-based file editing with explicit approval.
5. Add isolated execution and test sandbox.
6. Add D1 project memory and RAG knowledge library.
7. Add evaluation tests and optional fine-tuning experiments.
