import { Readable } from "node:stream";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { IncomingMessage, ServerResponse } from "node:http";
import handler, { GOT_IT_TEXT, HELLO_TEXT, replyFor, secretMatches } from "./telegram";

const SECRET = "test-secret";
const TOKEN = "123456:test-token-value";

type FakeResponse = ServerResponse & {
  statusCode: number;
  body: string;
  headers: Record<string, string>;
};

function makeRequest(options: {
  method?: string;
  secret?: string | null;
  body?: string;
}): IncomingMessage {
  const stream = Readable.from([
    Buffer.from(options.body ?? ""),
  ]) as unknown as IncomingMessage;
  (stream as unknown as { method: string }).method = options.method ?? "POST";
  const headers: Record<string, string> = {};
  if (options.secret !== null && options.secret !== undefined) {
    headers["x-telegram-bot-api-secret-token"] = options.secret;
  }
  (stream as unknown as { headers: Record<string, string> }).headers = headers;
  return stream;
}

function makeResponse(): FakeResponse {
  let body = "";
  const headers: Record<string, string> = {};
  const response = {
    statusCode: 200,
    body: "",
    headers,
    setHeader(name: string, value: string) {
      headers[name.toLowerCase()] = value;
    },
    end(chunk?: string) {
      if (typeof chunk === "string") body += chunk;
      response.body = body;
      return response;
    },
  };
  return response as unknown as FakeResponse;
}

function update(body: unknown): string {
  return JSON.stringify(body);
}

describe("secretMatches", () => {
  it("accepts the same secret and rejects a different one", () => {
    expect(secretMatches(SECRET, SECRET)).toBe(true);
    expect(secretMatches("short", SECRET)).toBe(false);
    expect(secretMatches(null, SECRET)).toBe(false);
    expect(secretMatches(SECRET, "")).toBe(false);
  });
});

describe("replyFor", () => {
  it("greets on /start and /help, answers anything else", () => {
    expect(replyFor("/start")).toBe(HELLO_TEXT);
    expect(replyFor("/help")).toBe(HELLO_TEXT);
    expect(replyFor("/start@MERCHANT26BOT")).toBe(HELLO_TEXT);
    expect(replyFor("hello there")).toBe(GOT_IT_TEXT);
  });
});

describe("POST /api/telegram", () => {
  beforeEach(() => {
    vi.stubEnv("TELEGRAM_WEBHOOK_SECRET", SECRET);
    vi.stubEnv("TELEGRAM_BOT_TOKEN", TOKEN);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("answers 401 when the secret header is missing", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const response = makeResponse();

    await handler(makeRequest({ body: update({}) }), response);

    expect(response.statusCode).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("answers 401 when the secret header is wrong", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const response = makeResponse();

    await handler(makeRequest({ secret: "nope", body: update({}) }), response);

    expect(response.statusCode).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends the hello text to the right chat on /start", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal("fetch", fetchMock);
    const response = makeResponse();

    await handler(
      makeRequest({
        secret: SECRET,
        body: update({
          update_id: 1,
          message: { chat: { id: 555 }, text: "/start" },
        }),
      }),
      response,
    );

    expect(response.statusCode).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`https://api.telegram.org/bot${TOKEN}/sendMessage`);
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({
      chat_id: 555,
      text: HELLO_TEXT,
    });
  });

  it("sends the got-it text for other words", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal("fetch", fetchMock);
    const response = makeResponse();

    await handler(
      makeRequest({
        secret: SECRET,
        body: update({
          update_id: 2,
          message: { chat: { id: 777 }, text: "any news" },
        }),
      }),
      response,
    );

    expect(response.statusCode).toBe(200);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({
      chat_id: 777,
      text: GOT_IT_TEXT,
    });
  });

  it("ignores an update with no message text", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const response = makeResponse();

    await handler(
      makeRequest({
        secret: SECRET,
        body: update({ update_id: 3, edited_message: { text: "hi" } }),
      }),
      response,
    );

    expect(response.statusCode).toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("answers 200 on bad JSON", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const response = makeResponse();

    await handler(makeRequest({ secret: SECRET, body: "{not json" }), response);

    expect(response.statusCode).toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("still answers 200 when Telegram fails", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 502 });
    vi.stubGlobal("fetch", fetchMock);
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = makeResponse();

    await handler(
      makeRequest({
        secret: SECRET,
        body: update({
          update_id: 9,
          message: { chat: { id: 42 }, text: "/start" },
        }),
      }),
      response,
    );

    expect(response.statusCode).toBe(200);
    expect(log).toHaveBeenCalledTimes(1);
    expect(String(log.mock.calls[0]?.[0])).toContain("9");
  });

  it("answers 405 to a non-POST method", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const response = makeResponse();

    await handler(
      makeRequest({ method: "GET", secret: SECRET, body: "" }),
      response,
    );

    expect(response.statusCode).toBe(405);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("never writes the bot token to a log", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error(`bad url bot${TOKEN}`));
    vi.stubGlobal("fetch", fetchMock);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = makeResponse();

    await handler(
      makeRequest({
        secret: SECRET,
        body: update({
          update_id: 5,
          message: { chat: { id: 1 }, text: "/start" },
        }),
      }),
      response,
    );

    expect(response.statusCode).toBe(200);
    const written = [...log.mock.calls, ...error.mock.calls]
      .flat()
      .map((part) => String(part))
      .join(" ");
    expect(written).not.toContain(TOKEN);
    expect(response.body).not.toContain(TOKEN);
  });
});
