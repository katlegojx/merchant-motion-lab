/**
 * The free helper's model client.
 *
 * Pollinations answers an OpenAI-shaped body and asks for no key, no card and
 * no account. Everything provider-specific lives in the config object below,
 * so a free Gemini key can replace the address and the model name later
 * without the sheet or the settings knowing.
 *
 * Only the typed question goes out, with one fixed system prompt. No stock, no
 * prices, no staff and no shop name ever join it.
 */
export const HELPER = {
  baseUrl: "https://text.pollinations.ai/openai",
  model: "openai",
};

/** Sent with every question, and nothing else is. */
export const HELPER_SYSTEM_PROMPT =
  "You help a shop assistant use The Merchant app, a stock and expiry app. " +
  "Answer in short, plain sentences. Say when you are not sure.";

/** The one failure the sheet knows how to show. */
export class HelperError extends Error {
  constructor(message = "The free helper did not answer.") {
    super(message);
    this.name = "HelperError";
  }
}

type Answer = {
  choices?: { message?: { content?: unknown } }[];
};

/**
 * Ask the free helper one question and return its words.
 *
 * A refused request, a body that is not JSON, or an answer that is blank all
 * throw the same error: the sheet has one plain line for every case.
 */
export async function askHelper(
  question: string,
  fetcher: typeof fetch = fetch,
): Promise<string> {
  let response: Response;
  try {
    response = await fetcher(HELPER.baseUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: HELPER.model,
        messages: [
          { role: "system", content: HELPER_SYSTEM_PROMPT },
          { role: "user", content: question },
        ],
        stream: false,
      }),
    });
  } catch {
    throw new HelperError();
  }

  if (!response.ok) throw new HelperError();

  let body: Answer;
  try {
    body = (await response.json()) as Answer;
  } catch {
    throw new HelperError();
  }

  const content = body.choices?.[0]?.message?.content;
  const answer = typeof content === "string" ? content.trim() : "";
  if (!answer) throw new HelperError();
  return answer;
}
