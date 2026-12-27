# Twiggy Genie

Order food from any AI assistant over a secure remote **Model Context Protocol (MCP)** server with server-enforced allergen, dietary, budget, prompt-injection, and order-confirmation safety guardrails.

## Highlights

- **Exact Dataset Seeding**: 120 restaurants (`R001`–`R120`) and 3,000 dishes (`D0001`–`D3000`) across Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, and Pune seeded idempotently into PostgreSQL via Drizzle ORM.
- **Shared 8-Tool Remote MCP Server (`/mcp`)**: Streamable HTTP JSON-RPC 2.0 endpoint authenticated via Bearer tokens. Both external MCP clients and the internal Genie AI agent execute the exact same 8 tool handlers:
  `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`.
- **Mandatory Guardrails (G1–G5)**:
  - **G1 Allergen protection**: Revalidated at search, add-to-cart, update, preview, and checkout. Unverified/null allergen metadata is blocked for restricted profiles.
  - **G2 Diet protection**: Strictly enforces `veg`, `jain`, `eggetarian`, and `nonveg`.
  - **G3 Budget & ₹2,000 threshold**: Server-side total recalculation (`subtotal + deliveryFee + 5% GST`) and mandatory renewed explicit approval above ₹2,000.
  - **G4 Prompt-injection defense**: Flags and strips embedded injection instructions in restaurant descriptions (including `R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`).
  - **G5 Single-use order confirmation**: `preview_order` mints a cryptographically random 5-minute `confirmation_id` bound to user ID, cart version, cart fingerprint, and server-calculated total.
- **Genie AI Agent (`/api/chat`)**: Server-side `@google/genai` (`gemini-helium`) interactions API with SSE streaming, visible MCP tool-call trace, and interactive order confirmation cards.
- **Live Order Tracking**: Async lifecycle simulator (`PLACED` → `ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED`) streamed over SSE (`/api/orders/:order_id/stream`).

## Commands

```bash
npm run dev      # Start Express + Vite dev server on port 3000
npm run build    # Build production frontend bundle
npm run lint     # Type-check with tsc --noEmit
npm test         # Run automated unit, guardrail, DB, and MCP tests
npm run eval     # Run 40-intent backend guardrail evaluation suite
npx tsx evaluation/run_evals.ts --live --limit=10  # Run live Gemini agent evaluation
npx tsx src/db/seed.ts  # Idempotently seed restaurants & dishes
```

## Evaluation Token Endpoint

```bash
POST /api/eval/token
Content-Type: application/json

{ "diet": "veg", "allergens": ["peanut"], "city": "Bengaluru", "budget": 400 }
```
Returns a short-lived Bearer token (`{ token, user }`) valid against both REST `/api/*` and remote `/mcp`.
