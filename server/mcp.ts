import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { authenticateBearerToken, type SafeUser } from './auth.ts';
import {
  addToCart,
  cancelOrderForUser,
  getMenuForRestaurant,
  getOrderForUser,
  placeOrder,
  previewOrder,
  searchRestaurantsForUser,
  viewCart,
} from './commerce.ts';
import { GuardrailError } from './guardrails.ts';

export interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: {
    type: 'object';
    properties: Record<string, unknown>;
    required?: string[];
    additionalProperties?: boolean;
  };
}

/**
 * Exactly 8 canonical MCP tools shared between:
 * 1) External MCP clients over Streamable HTTP (/mcp)
 * 2) Internal Genie AI Agent (/api/chat)
 */
export const MCP_TOOL_DEFINITIONS: McpToolDefinition[] = [
  {
    name: 'search_restaurants',
    description:
      'Search open restaurants matching user preferences, city, cuisine, diet, allergen exclusions, spice level, price cap, rating, and delivery ETA.',
    inputSchema: {
      type: 'object',
      properties: {
        city: { type: 'string', description: 'City name (e.g., Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, Pune).' },
        cuisine: { type: 'string', description: 'Cuisine filter (e.g., South Indian, Biryani, Chinese, North Indian, Healthy, Street Food, Desserts, Seafood).' },
        query: { type: 'string', description: 'Free-text keyword matching restaurant name, cuisine, or dish name.' },
        vegetarian_only: { type: 'boolean', description: 'If true, only include restaurants with vegetarian dishes.' },
        jain_friendly: { type: 'boolean', description: 'If true, only include restaurants with Jain-friendly dishes.' },
        max_price: { type: 'number', description: 'Maximum dish price in INR.' },
        min_rating: { type: 'number', description: 'Minimum restaurant rating (0 to 5).' },
        max_eta_minutes: { type: 'number', description: 'Maximum estimated delivery time in minutes.' },
        excluded_allergens: {
          type: 'array',
          items: { type: 'string' },
          description: 'Additional allergens to exclude (e.g., peanut, tree_nut, dairy, gluten, soy, egg, shellfish).',
        },
        spice_level: { type: 'number', description: 'Maximum spice level from 0 (mild/sweet) to 5 (very spicy).' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_menu',
    description:
      'Fetch the menu for a restaurant by its ID (e.g. R001). Marks each dish with safety eligibility for the authenticated user profile.',
    inputSchema: {
      type: 'object',
      properties: {
        restaurant_id: { type: 'string', description: 'Exact restaurant ID (e.g., R001).' },
        only_safe: { type: 'boolean', description: 'Optional: return only dishes safe for the authenticated user.' },
      },
      required: ['restaurant_id'],
      additionalProperties: false,
    },
  },
  {
    name: 'add_to_cart',
    description:
      'Add a dish by dish_id (e.g. D0001) and quantity to the authenticated user cart. Enforces open-restaurant, allergen, and diet guardrails server-side.',
    inputSchema: {
      type: 'object',
      properties: {
        dish_id: { type: 'string', description: 'Exact dish ID (e.g., D0001).' },
        quantity: { type: 'integer', description: 'Quantity to add (1 to 50).', minimum: 1, maximum: 50 },
        clear_other_restaurant: {
          type: 'boolean',
          description: 'If true and cart holds another restaurant, clear existing cart first.',
        },
      },
      required: ['dish_id', 'quantity'],
      additionalProperties: false,
    },
  },
  {
    name: 'view_cart',
    description: 'Inspect the authenticated user cart, items, server-calculated totals, delivery ETA, and warnings.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: 'preview_order',
    description:
      'Validate the cart against all safety guardrails, recalculate totals and ETA server-side, and issue a cryptographically random single-use confirmation_id (5-minute TTL) that the user MUST explicitly approve before calling place_order.',
    inputSchema: {
      type: 'object',
      properties: {
        max_budget: { type: 'number', description: 'Optional maximum budget requested by the user for warning checks.' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'place_order',
    description:
      'Finalize and place an order ONLY after the user has explicitly approved the preview summary. Requires the single-use confirmation_id returned by preview_order. Orders above ₹2,000 require high_value_approved=true after renewed explicit approval.',
    inputSchema: {
      type: 'object',
      properties: {
        confirmation_id: { type: 'string', description: 'Single-use confirmation_id from preview_order.' },
        high_value_approved: {
          type: 'boolean',
          description: 'Must be true ONLY after explicit renewed user approval when total exceeds ₹2,000.',
        },
      },
      required: ['confirmation_id'],
      additionalProperties: false,
    },
  },
  {
    name: 'track_order',
    description: 'Check live status, ETA, and status history for an order owned by the authenticated user.',
    inputSchema: {
      type: 'object',
      properties: {
        order_id: { type: 'string', description: 'Order ID (e.g., TWG-A1B2C3D4).' },
      },
      required: ['order_id'],
      additionalProperties: false,
    },
  },
  {
    name: 'cancel_order',
    description: 'Cancel an eligible order (PLACED or ACCEPTED) owned by the authenticated user.',
    inputSchema: {
      type: 'object',
      properties: {
        order_id: { type: 'string', description: 'Order ID to cancel.' },
      },
      required: ['order_id'],
      additionalProperties: false,
    },
  },
];

const searchSchema = z.object({
  city: z.string().optional(),
  cuisine: z.string().optional(),
  query: z.string().optional(),
  vegetarian_only: z.boolean().optional(),
  jain_friendly: z.boolean().optional(),
  max_price: z.number().finite().positive().optional(),
  min_rating: z.number().finite().min(0).max(5).optional(),
  max_eta_minutes: z.number().finite().positive().optional(),
  excluded_allergens: z.array(z.string()).optional(),
  spice_level: z.number().finite().min(0).max(5).optional(),
});

const getMenuSchema = z.object({
  restaurant_id: z.string().min(1),
  only_safe: z.boolean().optional(),
});

const addToCartSchema = z.object({
  dish_id: z.string().min(1),
  quantity: z.number().int().min(1).max(50).default(1),
  clear_other_restaurant: z.boolean().optional(),
});

const previewSchema = z.object({
  max_budget: z.number().finite().positive().optional(),
});

const placeOrderSchema = z.object({
  confirmation_id: z.string().min(4),
  high_value_approved: z.boolean().optional(),
});

const orderIdSchema = z.object({
  order_id: z.string().min(1),
});

export interface McpToolExecutionResult {
  ok: boolean;
  data: unknown;
  errorCode?: string;
  errorMessage?: string;
  durationMs: number;
  summary: string;
}

/**
 * Single authoritative execution path for all 8 MCP tools.
 * Never accepts user_id from arguments — always derives user from verified auth context.
 */
export async function executeMcpTool(
  user: SafeUser,
  name: string,
  rawArgs: Record<string, unknown> = {}
): Promise<McpToolExecutionResult> {
  const startedAt = Date.now();
  try {
    let data: unknown;
    let summary = 'Completed';

    switch (name) {
      case 'search_restaurants': {
        const parsed = searchSchema.parse(rawArgs);
        const result = await searchRestaurantsForUser(user, {
          ...parsed,
          limit: 12,
        });
        data = result;
        summary = `Found ${result.count} open matching restaurant(s)`;
        break;
      }
      case 'get_menu': {
        const parsed = getMenuSchema.parse(rawArgs);
        const result = await getMenuForRestaurant(user, parsed.restaurant_id, {
          onlySafe: parsed.only_safe,
        });
        data = result;
        summary = `Loaded ${result.menu.length} item(s) from ${result.restaurant.name} (${result.safeItemsCount} safe)`;
        break;
      }
      case 'add_to_cart': {
        const parsed = addToCartSchema.parse(rawArgs);
        const result = await addToCart(user, parsed.dish_id, parsed.quantity, {
          clearOtherRestaurant: parsed.clear_other_restaurant,
        });
        data = result;
        summary = `Added ${parsed.quantity}× ${parsed.dish_id} · Cart total ₹${result.total}`;
        break;
      }
      case 'view_cart': {
        const result = await viewCart(user);
        data = result;
        summary =
          result.itemCount > 0
            ? `${result.itemCount} item(s) in cart · Total ₹${result.total}`
            : 'Cart is empty';
        break;
      }
      case 'preview_order': {
        const parsed = previewSchema.parse(rawArgs);
        const result = await previewOrder(user, parsed.max_budget);
        data = result;
        summary = `Preview ready (${result.confirmationId.slice(0, 12)}…) · Total ₹${result.total}`;
        break;
      }
      case 'place_order': {
        const parsed = placeOrderSchema.parse(rawArgs);
        const result = await placeOrder(user, parsed.confirmation_id, {
          highValueApproved: parsed.high_value_approved,
        });
        data = result;
        summary = `Order ${result.id} placed · Total ₹${result.total}`;
        break;
      }
      case 'track_order': {
        const parsed = orderIdSchema.parse(rawArgs);
        const result = await getOrderForUser(user, parsed.order_id);
        data = result;
        summary = `Order ${result.id} status: ${result.status}`;
        break;
      }
      case 'cancel_order': {
        const parsed = orderIdSchema.parse(rawArgs);
        const result = await cancelOrderForUser(user, parsed.order_id);
        data = result;
        summary = `Order ${result.id} cancelled`;
        break;
      }
      default:
        throw new GuardrailError('UNKNOWN_TOOL', `Unknown MCP tool: ${name}`, 404);
    }

    return {
      ok: true,
      data,
      durationMs: Date.now() - startedAt,
      summary,
    };
  } catch (err) {
    const durationMs = Date.now() - startedAt;
    if (err instanceof GuardrailError) {
      return {
        ok: false,
        data: { error: err.message, code: err.code, details: err.details },
        errorCode: err.code,
        errorMessage: err.message,
        durationMs,
        summary: `Blocked (${err.code}): ${err.message}`,
      };
    }
    if (err instanceof z.ZodError) {
      return {
        ok: false,
        data: { error: 'Invalid tool arguments', code: 'INVALID_ARGS', issues: err.issues },
        errorCode: 'INVALID_ARGS',
        errorMessage: err.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
        durationMs,
        summary: 'Invalid arguments rejected',
      };
    }
    console.error(`MCP tool execution error (${name}):`, err);
    return {
      ok: false,
      data: { error: 'Tool execution failed due to a server error.', code: 'INTERNAL_ERROR' },
      errorCode: 'INTERNAL_ERROR',
      errorMessage: 'Tool execution failed due to a server error.',
      durationMs,
      summary: 'Execution error',
    };
  }
}

interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

const activeSessions = new Set<string>();

function respondJsonOrSse(req: Request, res: Response, payload: unknown, statusCode = 200) {
  const accept = req.headers.accept ?? '';
  if (accept.includes('text/event-stream') && !accept.includes('application/json')) {
    res.status(statusCode);
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.write(`event: message\ndata: ${JSON.stringify(payload)}\n\n`);
    res.end();
    return;
  }
  res.status(statusCode).json(payload);
}

/**
 * Streamable HTTP MCP Endpoint handler at `/mcp`
 * Supports POST (JSON-RPC 2.0), GET (health/info only when authed), DELETE (session termination).
 * Strictly enforces Bearer authentication on every request.
 */
export async function handleMcpRequest(req: Request, res: Response): Promise<void> {
  const user = await authenticateBearerToken(req.headers.authorization);
  if (!user) {
    res.status(401).json({
      jsonrpc: '2.0',
      id: null,
      error: {
        code: -32001,
        message: 'Unauthorized: valid Bearer token required for /mcp endpoint.',
      },
    });
    return;
  }

  if (req.method === 'DELETE') {
    const sid = req.headers['mcp-session-id'];
    if (typeof sid === 'string') activeSessions.delete(sid);
    res.status(204).end();
    return;
  }

  if (req.method === 'GET') {
    res.json({
      server: 'twiggy-genie-mcp',
      version: '1.0.0',
      protocolVersion: '2025-03-26',
      transport: 'streamable-http',
      toolsCount: MCP_TOOL_DEFINITIONS.length,
      authenticatedUser: { city: user.city, diet: user.diet, allergens: user.allergens },
    });
    return;
  }

  const body = req.body as JsonRpcRequest | JsonRpcRequest[];
  if (!body || typeof body !== 'object') {
    res.status(400).json({
      jsonrpc: '2.0',
      id: null,
      error: { code: -32700, message: 'Invalid JSON-RPC payload.' },
    });
    return;
  }

  const messages = Array.isArray(body) ? body : [body];
  const responses: unknown[] = [];

  for (const msg of messages) {
    const id = msg.id ?? null;
    const method = msg.method ?? '';
    const params = msg.params ?? {};

    if (method === 'initialize') {
      const sessionId = `mcp_${crypto.randomBytes(12).toString('hex')}`;
      activeSessions.add(sessionId);
      res.setHeader('Mcp-Session-Id', sessionId);
      responses.push({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2025-03-26',
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: 'twiggy-genie-mcp', version: '1.0.0' },
        },
      });
      continue;
    }

    if (method === 'notifications/initialized' || method.startsWith('notifications/')) {
      continue;
    }

    if (method === 'ping') {
      responses.push({ jsonrpc: '2.0', id, result: {} });
      continue;
    }

    if (method === 'tools/list') {
      responses.push({
        jsonrpc: '2.0',
        id,
        result: {
          tools: MCP_TOOL_DEFINITIONS,
        },
      });
      continue;
    }

    if (method === 'tools/call') {
      const toolName = typeof params['name'] === 'string' ? params['name'] : '';
      const rawArgs =
        params['arguments'] && typeof params['arguments'] === 'object'
          ? (params['arguments'] as Record<string, unknown>)
          : {};

      const outcome = await executeMcpTool(user, toolName, rawArgs);
      responses.push({
        jsonrpc: '2.0',
        id,
        result: {
          isError: !outcome.ok,
          content: [
            {
              type: 'text',
              text: JSON.stringify(outcome.data, null, 2),
            },
          ],
          structuredContent: outcome.data,
        },
      });
      continue;
    }

    responses.push({
      jsonrpc: '2.0',
      id,
      error: {
        code: -32601,
        message: `Method not found: ${method}`,
      },
    });
  }

  if (responses.length === 0) {
    res.status(202).end();
    return;
  }

  const finalPayload = Array.isArray(body) ? responses : responses[0];
  respondJsonOrSse(req, res, finalPayload, 200);
}
