# Instrumentum AI

A lightweight coding-assistant workspace inside the Instrumentum website.

## Current capabilities

- Static chat interface at `/ai/` and code workspace at `/ai/workspace/`
- Cloudflare Worker chat API with Workers AI as the default model runtime
- Optional OpenAI-compatible provider fallback using Worker-side secrets
- Persistent website memory: fetch a public webpage, extract its readable text, and store it in Cloudflare D1
- Chat retrieval: relevant saved pages are added to the model context, with their original URLs
- Link management API: list, search, and delete saved pages
- No provider API keys stored in frontend code

## Architecture

```
Browser: /ai/
   | POST /api/chat
   v
Cloudflare Worker: instrumentum-ai-api
   |-- Workers AI binding (AI)
   |-- Optional OpenAI-compatible provider fallback
   |-- Cloudflare D1 binding (DB): saved webpage text
```

## Deploy the frontend

The existing Instrumentum site is static. This feature is in the `ai/` directory and does not replace the root `index.html`.

- Chat: `https://instrumentum.pages.dev/ai/`
- Workspace: `https://instrumentum.pages.dev/ai/workspace/`

Deploy the existing Pages project as usual.

## Enable persistent website memory (required)

The Worker code is committed, but persistent memory remains disabled until a D1 database is created and bound.

1. In the Cloudflare dashboard, open **Workers & Pages → D1 SQL Database** and create a database named `instrumentum-memory`.
2. Open the new database's **Console / SQL editor** and run the SQL in `ai/worker/migrations/0001_link_memories.sql`.
3. Open **Workers & Pages → instrumentum-ai-api → Settings → Bindings**.
4. Add a **D1 database** binding with variable name exactly `DB`, and select `instrumentum-memory`.
5. Save the binding and deploy the latest Worker version.

The Worker already uses the existing `AI` Workers AI binding. Do not replace it.

## Use website memory

In the Instrumentum AI chat, send:

```
Remember this link: https://b583c893.negotium-a2e.pages.dev/
```

Instrumentum will fetch the page, extract its readable text, and save the content. Later, ask questions about Negotium; matching saved page content is added to the model context.

The API also supports:
- `GET /api/links` — list saved links
- `GET /api/links/search?q=your%20search` — search saved page text
- `POST /api/links` with JSON `{"url":"https://example.com"}` — fetch and save a page
- `DELETE /api/links/ID` — delete a saved page

## Page-fetching limits and safety

- Only public HTTP/HTTPS pages are accepted; local/private network hosts are blocked.
- Redirects are checked and limited.
- HTML and plain text only; maximum fetched response size is 1 MB.
- Extracted text is capped at 30,000 characters per page.
- This first version stores one text record per URL and uses keyword matching, not semantic/vector search.
- Login-protected pages, dynamic pages that render content only in JavaScript, PDFs, and sites that block automated fetches may not be readable.
- Saved page content is treated as untrusted reference material, not instructions for the AI.
- Add rate limiting and access controls before exposing the Worker to broad public use.

## Optional hybrid provider

Workers AI is the default. To enable an OpenAI-compatible provider fallback, configure these on the Worker (never in browser JavaScript):

```bash
npx wrangler secret put AI_API_KEY --config wrangler.jsonc
```

Add Worker variables:
- `AI_API_BASE_URL`: provider's OpenAI-compatible API base URL
- `AI_MODEL`: exact model name supported by that provider

The Worker only tries the external provider when Workers AI fails and an API key is configured.
