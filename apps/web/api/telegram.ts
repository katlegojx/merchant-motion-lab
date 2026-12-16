import { createHash, timingSafeEqual } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";

/**
 * Telegram webhook for @MERCHANT26BOT (THE-MERCHANT).
 *
 * One small route: POST /api/telegram. It checks the secret Telegram sends,
 * answers a message with fixed text, and never touches the database. The bot
 * token is only ever sent to Telegram; it is never logged and never returned.
 */

const TELEGRAM_API = "https://api.telegram.org";
const SEND_TIMEOUT_MS = 10_000;

export const HELLO_TEXT =
  "Hello from The-Merchant. This bot is connected. Staff sign-in and stock alerts come next.";

export const GOT_IT_TEXT =
  "I got your message. This bot is connected. Commands come next.";

type TelegramUpdate = {
  update_id?: number;
  message?: {
    chat?: { id?: number | string };
    text?: string;
  };
};

type RequestWithBody = IncomingMessage & { body?: unknown };

/** Compare two secrets by their SHA-256 hashes, so lengths never matter. */
export function secretMatches(header: string | null, secret: string): boolean {
  if (!header || !secret) return false;
  const headerHash = createHash("sha256").update(header).digest();
  const secretHash = createHash("sha256").update(secret).digest();
  return timingSafeEqual(headerHash, secretHash);
}

/** Pick the reply. `/start` and `/help` get the hello text. */
export function replyFor(text: string): string {
  const command = (text.trim().split(/\s+/)[0] ?? "").toLowerCase();
  const bare = command.split("@")[0] ?? "";
  return bare === "/start" || bare === "/help" ? HELLO_TEXT : GOT_IT_TEXT;
}

/** Vercel often pre-parses the body; otherwise read the stream ourselves. */
async function readBody(req: RequestWithBody): Promise<string> {
  if (typeof req.body === "string") return req.body;
  if (req.body && typeof req.body === "object") return JSON.stringify(req.body);

  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : (chunk as Buffer));
  }
  return Buffer.concat(chunks).toString("utf8");
}

function headerValue(
  headers: IncomingMessage["headers"],
  name: string,
): string | null {
  const value = headers[name];
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value[0] ?? null;
  return null;
}

async function sendMessage(
  token: string,
  chatId: number | string,
  text: string,
): Promise<void> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SEND_TIMEOUT_MS);
  try {
    const response = await fetch(
      `${TELEGRAM_API}/bot${token}/sendMessage`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ chat_id: chatId, text }),
        signal: controller.signal,
      },
    );
    // The status is safe to report; the URL holds the token, so it is not.
    if (!response.ok) {
      throw new Error(`sendMessage answered ${response.status}`);
    }
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  if (request.method !== "POST") {
    response.statusCode = 405;
    response.setHeader("allow", "POST");
    response.end();
    return;
  }

  const secret = process.env.TELEGRAM_WEBHOOK_SECRET ?? "";
  const header = headerValue(
    request.headers,
    "x-telegram-bot-api-secret-token",
  );
  if (!secretMatches(header, secret)) {
    response.statusCode = 401;
    response.end();
    return;
  }

  let update: TelegramUpdate | null = null;
  try {
    const raw = await readBody(request as RequestWithBody);
    update = raw ? (JSON.parse(raw) as TelegramUpdate) : null;
  } catch {
    // Bad JSON: tell Telegram it is fine, there is nothing to retry.
    response.statusCode = 200;
    response.end();
    return;
  }

  const text = update?.message?.text;
  const chatId = update?.message?.chat?.id;
  if (typeof text !== "string" || chatId === undefined || chatId === null) {
    response.statusCode = 200;
    response.end();
    return;
  }

  const token = process.env.TELEGRAM_BOT_TOKEN ?? "";
  if (!token) {
    console.error("telegram: TELEGRAM_BOT_TOKEN is not set");
    response.statusCode = 200;
    response.end();
    return;
  }

  try {
    await sendMessage(token, chatId, replyFor(text));
  } catch (error) {
    const kind = error instanceof Error ? error.name : "UnknownError";
    const updateId = update?.update_id ?? "unknown";
    console.error(`telegram: sendMessage failed for update ${updateId} (${kind})`);
  }

  response.statusCode = 200;
  response.end();
}
