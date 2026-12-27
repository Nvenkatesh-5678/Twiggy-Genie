# Twiggy Genie
### AI-Powered Food Ordering Platform Using Model Context Protocol (MCP)

## About the Project

Twiggy Genie is an AI-powered food ordering platform that allows users to search for restaurants, explore menus, manage their shopping carts, and place food orders through natural-language conversations.

I developed this project to explore how AI assistants can interact with real-world applications using the Model Context Protocol (MCP). It provides a secure remote MCP server that allows external AI assistants and Twiggy Genie's own AI agent to access the same food-ordering functionality.

The main focus of this project is to make AI-based food ordering reliable by implementing security checks for dietary preferences, food allergens, budget restrictions, prompt injection, and order confirmation.

## Key Features

### 1. Restaurant and Menu Management
- Integrated the provided dataset containing 120 restaurants and 3,000 dishes.
- Supports six Indian cities: Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, and Pune.
- Restaurant search based on city, cuisine, rating, price, and availability.
- Menu filtering based on dietary preferences, allergens, and spice levels.
- Delivery time estimation based on food preparation time and travel distance.

### 2. MCP Server Integration
Implemented a remote MCP server using Streamable HTTP transport with Bearer token authentication.

The server provides eight tools:

1. `search_restaurants` – Find restaurants based on user requirements.
2. `get_menu` – Retrieve restaurant menus and dish information.
3. `add_to_cart` – Add selected dishes to the shopping cart.
4. `view_cart` – View cart items and total price.
5. `preview_order` – Generate an order preview and confirmation ID.
6. `place_order` – Place an order after validating confirmation.
7. `track_order` – Check the current order status.
8. `cancel_order` – Cancel eligible orders.

These tools are shared between the Genie AI agent and external MCP-compatible clients.

### 3. Genie AI Agent
Built an AI-powered chat assistant that understands natural-language food requests and performs ordering operations through MCP tools.

Examples:
- Finding vegetarian food under a specific budget.
- Searching for Jain-friendly restaurants.
- Avoiding specific food allergens.
- Modifying cart quantities.
- Replacing dishes based on spice preferences.
- Tracking and cancelling orders.

The agent also supports multi-turn conversations, streaming responses, and visible tool-execution traces.

### 4. Security and Safety Guardrails

Implemented server-side validation to ensure that AI-generated actions follow user requirements.

- **Allergen Protection:** Prevents dishes containing restricted or unverified allergens from being added to the cart.
- **Dietary Restrictions:** Enforces vegetarian, Jain, eggetarian, and non-vegetarian preferences.
- **Budget Validation:** Calculates the final order amount on the server and requires additional approval for orders above ₹2,000.
- **Prompt Injection Protection:** Treats restaurant descriptions and menu content as untrusted data and prevents embedded instructions from overriding system rules.
- **Secure Order Confirmation:** Uses cryptographically generated, time-limited, single-use confirmation IDs linked to the authenticated user and cart state.

### 5. Cart and Order Management
- Add, remove, and update cart items.
- Calculate subtotal, delivery charges, GST, and final amount.
- Validate the cart before checkout.
- Prevent orders from closed restaurants.
- Maintain individual user carts and order histories.
- Require explicit confirmation before placing orders.

### 6. Live Order Tracking

Implemented an order-status simulator with the following lifecycle:

`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`

Order status updates are streamed to the frontend using Server-Sent Events (SSE).

## Dataset

The project uses the provided Twiggy Genie dataset:

| Dataset | Records |
|---|---:|
| Restaurants | 120 |
| Dishes | 3,000 |
| Sample user intents | 40 |

Original dataset IDs are preserved, and the records are seeded into PostgreSQL using Drizzle ORM.

## Technology Stack

- **Frontend:** React, TypeScript, Vite
- **Backend:** Node.js, Express
- **Database:** PostgreSQL
- **ORM:** Drizzle ORM
- **AI Integration:** Google Gemini API (`@google/genai`)
- **MCP:** Model Context Protocol, Streamable HTTP
- **Authentication:** Bearer tokens and JWT
- **Real-time Communication:** Server-Sent Events (SSE)
- **Testing:** Automated unit, database, MCP, and guardrail tests

## Evaluation and Testing

I implemented an automated evaluation suite using the 40 sample user intents provided with the dataset.

The evaluation covers:
- Allergen restrictions.
- Dietary restrictions.
- Budget validation.
- Order confirmation.
- Prompt injection handling.
- Authentication and user isolation.

**Evaluation Result: 40/40 test cases passed**, with zero reported allergen, dietary, budget, confirmation, or prompt-injection violations in the backend guardrail suite.

Additional live Gemini agent evaluations can be run separately.

## Running the Project Locally

Clone the repository:

```bash
git clone <your-github-repository-url>
cd twiggy-genie
```

Install dependencies:

```bash
npm install
```

Configure the environment variables in `.env`:

```env
DATABASE_URL=
JWT_SECRET=
GEMINI_API_KEY=
GEMINI_MODEL=
```

Initialize and seed the database:

```bash
npx tsx src/db/seed.ts
```

Start the application:

```bash
npm run dev
```

## Available Commands

```bash
npm run dev
npm run build
npm run lint
npm test
npm run eval
```

Run live Gemini agent evaluation:

```bash
npx tsx evaluation/run_evals.ts --live --limit=10
```

## Evaluation Token API

For automated testing, the application provides:

`POST /api/eval/token`

Example request:

```json
{
  "diet": "veg",
  "allergens": ["peanut"],
  "city": "Bengaluru",
  "budget": 400
}
```

The endpoint creates a fresh test user and returns an authentication token that can be used with the REST API and MCP server.

## Project Objective

Through this project, I aimed to understand how MCP can connect AI assistants with real-world services while maintaining security, user preferences, and reliable transaction handling.

The project demonstrates the integration of AI agents, backend commerce services, database management, secure tool execution, and real-time communication in a single application.
