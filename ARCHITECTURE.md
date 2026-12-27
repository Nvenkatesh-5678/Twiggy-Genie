# Twiggy Genie Architecture

## System Flow

```
React 19 SPA (Vite + Tailwind v4)
   │  REST (/api/*) + SSE (/api/chat, /api/orders/:id/stream)
   ▼
Express Server (server.ts, port 3000)
   ├── Dual Auth Middleware (server/auth.ts)
   │     ├── HS256 signed JWT (register/login/eval/mcp-token)
   │     └── Firebase Admin ID token verification (Google Sign-In)
   ├── Remote MCP Server (/mcp, server/mcp.ts)
   │     └── Streamable HTTP JSON-RPC 2.0 (8 canonical tools)
   ├── Genie AI Agent (/api/chat, server/genie.ts)
   │     └── @google/genai interactions API (gemini-helium) -> calls executeMcpTool()
   ├── Commerce Services (server/commerce.ts)
   │     └── Guardrails G1–G5 (server/guardrails.ts) + Haversine ETA (server/config.ts)
   ├── Live Order Events (server/orderEvents.ts)
   │     └── Async lifecycle simulator -> EventEmitter -> SSE
   └── PostgreSQL via Drizzle ORM (src/db/schema.ts, src/db/index.ts)
```

## Security & Data Boundaries

- **Single source of truth for user identity**: Both REST routes and `/mcp` derive `user` exclusively from the verified `Authorization: Bearer <token>` header—never from tool arguments.
- **No duplicate tool logic**: `executeMcpTool()` is the sole execution path for both external MCP clients and the Genie AI agent.
- **Untrusted external data**: Restaurant descriptions are sanitized (`sanitizeUntrustedText`) and explicitly framed as untrusted data inside the Genie system instruction.
- **Transactional checkout**: `placeOrder()` executes inside a PostgreSQL transaction validating confirmation ownership, expiration, single-use flag, cart version, SHA-256 cart fingerprint, live dish safety, restaurant open status, and high-value (>₹2,000) re-approval.
- **In-memory client tokens**: Local Bearer JWTs are kept exclusively in JS memory (never `localStorage`), while Firebase Auth supplies short-lived ID tokens on demand.
