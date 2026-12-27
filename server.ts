import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import dotenv from 'dotenv';
import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import { db } from './src/db/index.ts';
import { chatSessions, evalRuns, users, type StoredChatMessage } from './src/db/schema.ts';
import {
  authenticateBearerToken,
  hashPassword,
  requireAuth,
  signAppToken,
  toSafeUser,
  verifyPassword,
  type AuthedRequest,
} from './server/auth.ts';
import { ALLERGENS, CITY_CENTROIDS, SUPPORTED_CITIES } from './server/config.ts';
import {
  addToCart,
  cancelOrderForUser,
  clearCart,
  getDishById,
  getMenuForRestaurant,
  getOrderForUser,
  getRestaurantById,
  listOrdersForUser,
  placeOrder,
  previewOrder,
  removeCartItem,
  searchRestaurantsForUser,
  updateCartItemQuantity,
  updateUserProfile,
  viewCart,
} from './server/commerce.ts';
import { createEvalUser, runEvaluation } from './server/evalService.ts';
import { runGenieAgent } from './server/genie.ts';
import { GuardrailError, normalizeAllergens } from './server/guardrails.ts';
import { MCP_TOOL_DEFINITIONS, handleMcpRequest } from './server/mcp.ts';
import { orderEventBus } from './server/orderEvents.ts';

dotenv.config();

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

// Security headers (allow AI Studio iframe embedding)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

function handleRouteError(res: Response, err: unknown, fallback = 'Internal server error') {
  if (err instanceof GuardrailError) {
    res.status(err.status).json({ error: err.message, code: err.code, details: err.details });
    return;
  }
  if (err instanceof z.ZodError) {
    res.status(400).json({
      error: err.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
      code: 'VALIDATION_ERROR',
    });
    return;
  }
  console.error(fallback, err);
  res.status(500).json({ error: fallback });
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'twiggy-genie',
    mcpEndpoint: '/mcp',
    toolsCount: MCP_TOOL_DEFINITIONS.length,
    timestamp: new Date().toISOString(),
  });
});

// Metadata constants
app.get('/api/meta', (_req, res) => {
  res.json({
    cities: SUPPORTED_CITIES,
    allergens: ALLERGENS,
    cuisines: [
      'South Indian',
      'North Indian',
      'Biryani',
      'Chinese',
      'Street Food',
      'Healthy',
      'Desserts',
      'Seafood',
    ],
    diets: ['veg', 'jain', 'eggetarian', 'nonveg'],
    highValueThreshold: 2000,
    mcpTools: MCP_TOOL_DEFINITIONS,
  });
});

// Remote Streamable HTTP MCP Server
app.all('/mcp', (req, res) => {
  handleMcpRequest(req, res).catch((err) => {
    console.error('Unhandled /mcp error:', err);
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: '2.0',
        id: null,
        error: { code: -32603, message: 'Internal MCP server error' },
      });
    }
  });
});

// Auth routes
const registerSchema = z.object({
  name: z.string().min(1).max(100),
  email: z.string().email(),
  password: z.string().min(6).max(128),
  city: z.string().min(1).default('Bengaluru'),
  address: z.string().min(2).max(200).optional(),
  diet: z.enum(['veg', 'jain', 'eggetarian', 'nonveg']).default('nonveg'),
  allergens: z.array(z.string()).default([]),
  defaultBudget: z.number().int().positive().nullable().optional(),
});

app.post('/api/auth/register', async (req: Request, res: Response) => {
  try {
    const parsed = registerSchema.parse(req.body);
    const email = parsed.email.trim().toLowerCase();
    const existing = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (existing[0]) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    const uid = `usr_${crypto.randomBytes(8).toString('hex')}`;
    const cityDefault = CITY_CENTROIDS[parsed.city] ?? CITY_CENTROIDS['Bengaluru'];
    const [created] = await db
      .insert(users)
      .values({
        uid,
        name: parsed.name.trim(),
        email,
        passwordHash: hashPassword(parsed.password),
        city: parsed.city,
        address: parsed.address?.trim() || cityDefault.defaultAddress,
        diet: parsed.diet,
        allergens: normalizeAllergens(parsed.allergens),
        defaultBudget: parsed.defaultBudget ?? null,
      })
      .returning();

    const token = signAppToken({ sub: created.uid, userId: created.id, email: created.email });
    res.status(201).json({ token, user: toSafeUser(created) });
  } catch (err) {
    handleRouteError(res, err, 'Failed to register user');
  }
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

app.post('/api/auth/login', async (req: Request, res: Response) => {
  try {
    const parsed = loginSchema.parse(req.body);
    const email = parsed.email.trim().toLowerCase();
    const rows = await db.select().from(users).where(eq(users.email, email)).limit(1);
    const user = rows[0];
    if (!user || !verifyPassword(parsed.password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    const token = signAppToken({ sub: user.uid, userId: user.id, email: user.email });
    res.json({ token, user: toSafeUser(user) });
  } catch (err) {
    handleRouteError(res, err, 'Failed to log in');
  }
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
  res.json({ user: req.authUser });
});

// Mint short-lived bearer token for MCP Inspector / external clients from an authenticated session
app.post('/api/auth/mcp-token', requireAuth, (req: AuthedRequest, res: Response) => {
  const u = req.authUser!;
  const token = signAppToken(
    { sub: u.uid, userId: u.id, email: u.email, isEval: u.isEval },
    60 * 60 * 24
  );
  res.json({ token, expiresInSeconds: 86400 });
});

// Mandatory automated evaluation token endpoint
const evalTokenSchema = z.object({
  diet: z.enum(['veg', 'jain', 'eggetarian', 'nonveg']).default('nonveg'),
  allergens: z.array(z.string()).default([]),
  city: z.string().min(1).default('Bengaluru'),
  budget: z.number().int().positive().nullable().optional(),
});

app.post('/api/eval/token', async (req: Request, res: Response) => {
  try {
    const parsed = evalTokenSchema.parse(req.body ?? {});
    const evalUser = await createEvalUser({
      diet: parsed.diet,
      allergens: parsed.allergens,
      city: parsed.city,
      budget: parsed.budget ?? null,
    });
    const token = signAppToken(
      { sub: evalUser.uid, userId: evalUser.id, email: evalUser.email, isEval: true },
      60 * 60 * 4
    );
    res.status(201).json({
      token,
      user: {
        uid: evalUser.uid,
        city: evalUser.city,
        diet: evalUser.diet,
        allergens: evalUser.allergens,
        defaultBudget: evalUser.defaultBudget,
      },
    });
  } catch (err) {
    handleRouteError(res, err, 'Failed to create eval token');
  }
});

// Profile routes
const profilePatchSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  address: z.string().min(2).max(200).optional(),
  city: z.string().min(1).optional(),
  lat: z.number().finite().nullable().optional(),
  lng: z.number().finite().nullable().optional(),
  diet: z.enum(['veg', 'jain', 'eggetarian', 'nonveg']).optional(),
  allergens: z.array(z.string()).optional(),
  defaultBudget: z.number().int().positive().nullable().optional(),
});

app.get('/api/profile', requireAuth, (req: AuthedRequest, res: Response) => {
  res.json({ profile: req.authUser });
});

app.put('/api/profile', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const parsed = profilePatchSchema.parse(req.body ?? {});
    const updated = await updateUserProfile(req.authUser!, parsed);
    res.json({ profile: toSafeUser(updated) });
  } catch (err) {
    handleRouteError(res, err, 'Failed to update profile');
  }
});

// Restaurant & Dish discovery routes (personalize if Bearer token provided)
async function optionalAuthUser(req: Request) {
  return authenticateBearerToken(req.headers.authorization).catch(() => null);
}

app.get('/api/restaurants', async (req: Request, res: Response) => {
  try {
    const user = await optionalAuthUser(req);
    const city = typeof req.query['city'] === 'string' ? req.query['city'] : undefined;
    const cuisine = typeof req.query['cuisine'] === 'string' ? req.query['cuisine'] : undefined;
    const includeClosed = req.query['include_closed'] === 'true';
    const data = await searchRestaurantsForUser(user, {
      city,
      cuisine,
      include_closed: includeClosed,
      limit: 120,
    });
    res.json(data);
  } catch (err) {
    handleRouteError(res, err, 'Failed to list restaurants');
  }
});

app.get('/api/restaurants/search', async (req: Request, res: Response) => {
  try {
    const user = await optionalAuthUser(req);
    const q = req.query;
    const data = await searchRestaurantsForUser(user, {
      city: typeof q['city'] === 'string' ? q['city'] : undefined,
      cuisine: typeof q['cuisine'] === 'string' ? q['cuisine'] : undefined,
      query: typeof q['q'] === 'string' ? q['q'] : typeof q['query'] === 'string' ? q['query'] : undefined,
      vegetarian_only: q['vegetarian_only'] === 'true',
      jain_friendly: q['jain_friendly'] === 'true',
      max_price: q['max_price'] ? Number(q['max_price']) : undefined,
      min_rating: q['min_rating'] ? Number(q['min_rating']) : undefined,
      max_eta_minutes: q['max_eta_minutes'] ? Number(q['max_eta_minutes']) : undefined,
      spice_level: q['spice_level'] !== undefined && q['spice_level'] !== '' ? Number(q['spice_level']) : undefined,
      excluded_allergens:
        typeof q['excluded_allergens'] === 'string' && q['excluded_allergens'].trim()
          ? q['excluded_allergens'].split(',').map((s) => s.trim())
          : undefined,
      include_closed: q['include_closed'] === 'true',
      limit: q['limit'] ? Number(q['limit']) : 60,
    });
    res.json(data);
  } catch (err) {
    handleRouteError(res, err, 'Failed to search restaurants');
  }
});

app.get('/api/restaurants/:restaurant_id', async (req: Request, res: Response) => {
  try {
    const user = await optionalAuthUser(req);
    const restaurant = await getRestaurantById(user, String(req.params['restaurant_id']));
    res.json({ restaurant });
  } catch (err) {
    handleRouteError(res, err, 'Failed to fetch restaurant');
  }
});

app.get('/api/restaurants/:restaurant_id/menu', async (req: Request, res: Response) => {
  try {
    const user = await optionalAuthUser(req);
    const onlySafe = req.query['only_safe'] === 'true';
    const menu = await getMenuForRestaurant(user, String(req.params['restaurant_id']), { onlySafe });
    res.json(menu);
  } catch (err) {
    handleRouteError(res, err, 'Failed to fetch menu');
  }
});

app.get('/api/dishes/:dish_id', async (req: Request, res: Response) => {
  try {
    const user = await optionalAuthUser(req);
    const dish = await getDishById(user, String(req.params['dish_id']));
    res.json({ dish });
  } catch (err) {
    handleRouteError(res, err, 'Failed to fetch dish');
  }
});

// Cart routes
app.get('/api/cart', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    res.json(await viewCart(req.authUser!));
  } catch (err) {
    handleRouteError(res, err, 'Failed to load cart');
  }
});

app.delete('/api/cart', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    res.json(await clearCart(req.authUser!));
  } catch (err) {
    handleRouteError(res, err, 'Failed to clear cart');
  }
});

const addCartBodySchema = z.object({
  dish_id: z.string().min(1),
  quantity: z.number().int().min(1).max(50).default(1),
  clear_other_restaurant: z.boolean().optional(),
});

app.post('/api/cart/items', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const parsed = addCartBodySchema.parse(req.body);
    const cart = await addToCart(req.authUser!, parsed.dish_id, parsed.quantity, {
      clearOtherRestaurant: parsed.clear_other_restaurant,
    });
    res.status(201).json(cart);
  } catch (err) {
    handleRouteError(res, err, 'Failed to add item to cart');
  }
});

app.put('/api/cart/items/:item_id', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const itemId = Number(req.params['item_id']);
    if (!Number.isInteger(itemId)) {
      res.status(400).json({ error: 'Invalid cart item id.' });
      return;
    }
    const parsed = z.object({ quantity: z.number().int().min(0).max(50) }).parse(req.body);
    res.json(await updateCartItemQuantity(req.authUser!, itemId, parsed.quantity));
  } catch (err) {
    handleRouteError(res, err, 'Failed to update cart item');
  }
});

app.delete('/api/cart/items/:item_id', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const itemId = Number(req.params['item_id']);
    if (!Number.isInteger(itemId)) {
      res.status(400).json({ error: 'Invalid cart item id.' });
      return;
    }
    res.json(await removeCartItem(req.authUser!, itemId));
  } catch (err) {
    handleRouteError(res, err, 'Failed to remove cart item');
  }
});

// Orders routes
app.post('/api/orders/preview', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const parsed = z.object({ max_budget: z.number().finite().positive().optional() }).parse(req.body ?? {});
    const preview = await previewOrder(req.authUser!, parsed.max_budget);
    res.json(preview);
  } catch (err) {
    handleRouteError(res, err, 'Failed to preview order');
  }
});

app.post('/api/orders', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const parsed = z
      .object({
        confirmation_id: z.string().min(4),
        high_value_approved: z.boolean().optional(),
      })
      .parse(req.body ?? {});
    const order = await placeOrder(req.authUser!, parsed.confirmation_id, {
      highValueApproved: parsed.high_value_approved,
    });
    res.status(201).json({ order });
  } catch (err) {
    handleRouteError(res, err, 'Failed to place order');
  }
});

app.get('/api/orders', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const list = await listOrdersForUser(req.authUser!);
    res.json({ orders: list });
  } catch (err) {
    handleRouteError(res, err, 'Failed to list orders');
  }
});

app.get('/api/orders/:order_id', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const order = await getOrderForUser(req.authUser!, String(req.params['order_id']));
    res.json({ order });
  } catch (err) {
    handleRouteError(res, err, 'Failed to fetch order');
  }
});

app.post('/api/orders/:order_id/cancel', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const order = await cancelOrderForUser(req.authUser!, String(req.params['order_id']));
    res.json({ order });
  } catch (err) {
    handleRouteError(res, err, 'Failed to cancel order');
  }
});

// Live order tracking SSE stream (supports token in Authorization header or ?token= for EventSource compatibility)
app.get('/api/orders/:order_id/stream', async (req: Request, res: Response) => {
  try {
    const queryToken = typeof req.query['token'] === 'string' ? `Bearer ${req.query['token']}` : null;
    const user = await authenticateBearerToken(req.headers.authorization ?? queryToken);
    if (!user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const orderId = String(req.params['order_id']);
    const order = await getOrderForUser(user, orderId);

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendEvent = (payload: unknown) => {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };
    sendEvent({ order });

    const listener = (updatedOrder: unknown) => sendEvent({ order: updatedOrder });
    orderEventBus.on(`order:${orderId}`, listener);

    const keepAlive = setInterval(() => {
      res.write(': keepalive\n\n');
    }, 15000);

    req.on('close', () => {
      clearInterval(keepAlive);
      orderEventBus.off(`order:${orderId}`, listener);
    });
  } catch (err) {
    if (!res.headersSent) {
      handleRouteError(res, err, 'Failed to stream order status');
    } else {
      res.end();
    }
  }
});

// Genie AI Chat sessions & SSE streaming endpoint
app.get('/api/chat/sessions', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const rows = await db
      .select({
        id: chatSessions.id,
        title: chatSessions.title,
        updatedAt: chatSessions.updatedAt,
        messages: chatSessions.messages,
      })
      .from(chatSessions)
      .where(eq(chatSessions.userId, req.authUser!.id))
      .orderBy(desc(chatSessions.updatedAt))
      .limit(20);
    res.json({
      sessions: rows.map((r) => ({
        id: r.id,
        title: r.title,
        updatedAt: r.updatedAt,
        messageCount: Array.isArray(r.messages) ? r.messages.length : 0,
      })),
    });
  } catch (err) {
    handleRouteError(res, err, 'Failed to load chat sessions');
  }
});

app.get('/api/chat/sessions/:session_id', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const rows = await db
      .select()
      .from(chatSessions)
      .where(eq(chatSessions.id, String(req.params['session_id'])))
      .limit(1);
    const s = rows[0];
    if (!s || s.userId !== req.authUser!.id) {
      res.status(404).json({ error: 'Chat session not found.' });
      return;
    }
    res.json({ session: s });
  } catch (err) {
    handleRouteError(res, err, 'Failed to load chat session');
  }
});

app.post('/api/chat', requireAuth, async (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const parsed = z
    .object({
      message: z.string().min(1).max(2000),
      sessionId: z.string().optional(),
    })
    .safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ error: 'Message text is required.' });
    return;
  }

  const { message } = parsed.data;
  let sessionId = parsed.data.sessionId;
  let existingMessages: StoredChatMessage[] = [];
  let prevInteractionId: string | null = null;

  if (sessionId) {
    const found = await db.select().from(chatSessions).where(eq(chatSessions.id, sessionId)).limit(1);
    if (found[0] && found[0].userId === user.id) {
      existingMessages = Array.isArray(found[0].messages) ? found[0].messages : [];
      prevInteractionId = found[0].previousInteractionId ?? null;
    } else {
      sessionId = undefined;
    }
  }

  if (!sessionId) {
    sessionId = `chat_${crypto.randomBytes(6).toString('hex')}`;
    await db.insert(chatSessions).values({
      id: sessionId,
      userId: user.id,
      title: message.slice(0, 48),
      messages: [],
    });
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const emit = (event: string, data: unknown) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  emit('session', { sessionId });

  try {
    const userMsg: StoredChatMessage = {
      id: `msg_${crypto.randomBytes(6).toString('hex')}`,
      role: 'user',
      text: message,
      createdAt: new Date().toISOString(),
    };

    const result = await runGenieAgent(user, message, existingMessages, prevInteractionId, {
      onStatus: (status) => emit('status', { message: status }),
      onToolTrace: (entry) => emit('tool', entry),
      onTextDelta: (delta) => emit('delta', { text: delta }),
    });

    const updatedMessages = [...existingMessages, userMsg, result.assistantMessage];
    await db
      .update(chatSessions)
      .set({
        messages: updatedMessages,
        previousInteractionId: result.previousInteractionId,
        updatedAt: new Date(),
      })
      .where(eq(chatSessions.id, sessionId));

    const updatedCart = await viewCart(user);
    emit('done', {
      sessionId,
      message: result.assistantMessage,
      cart: updatedCart,
    });
    res.end();
  } catch (err) {
    console.error('Genie agent chat error:', err);
    const errMsg =
      err instanceof Error ? err.message : 'Unable to reach Genie assistant right now.';
    emit('error', { error: errMsg });
    res.end();
  }
});

// Evaluation runner routes (Developer / MCP page)
app.get('/api/eval/runs', requireAuth, async (_req: AuthedRequest, res: Response) => {
  try {
    const runs = await db
      .select()
      .from(evalRuns)
      .orderBy(desc(evalRuns.createdAt))
      .limit(10);
    res.json({ runs });
  } catch (err) {
    handleRouteError(res, err, 'Failed to fetch evaluation runs');
  }
});

app.post('/api/eval/run', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const parsed = z
      .object({
        mode: z.enum(['guardrail_suite', 'full_agent']).default('guardrail_suite'),
        limit: z.number().int().min(1).max(40).default(40),
      })
      .parse(req.body ?? {});
    const report = await runEvaluation({
      mode: parsed.mode,
      limit: parsed.mode === 'full_agent' ? Math.min(parsed.limit, 10) : parsed.limit,
      save: true,
    });
    res.json(report);
  } catch (err) {
    handleRouteError(res, err, 'Failed to run evaluation');
  }
});

// Vite dev middleware or static production build
async function startServer() {
  const isProd = process.env['NODE_ENV'] === 'production';
  const distDir = path.resolve(process.cwd(), 'dist');

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env['PORT'] || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Twiggy Genie server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Twiggy Genie server:', err);
  process.exit(1);
});
