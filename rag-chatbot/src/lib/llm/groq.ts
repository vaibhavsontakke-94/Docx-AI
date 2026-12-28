import OpenAI from "openai";

export const GROQ_BASE_URL = "https://api.groq.com/openai/v1";
export const GROQ_MODEL = process.env.GROQ_MODEL || "openai/gpt-oss-120b";

export const isGroqConfigured = Boolean(process.env.GROQ_API_KEY);

export const groq = new OpenAI({
  apiKey: process.env.GROQ_API_KEY || "placeholder-groq-key",
  baseURL: GROQ_BASE_URL,
});

export type ChatMessage = OpenAI.Chat.Completions.ChatCompletionMessageParam;

export async function createChatCompletion(messages: ChatMessage[]) {
  return groq.chat.completions.create({
    model: GROQ_MODEL,
    messages,
    ...(GROQ_MODEL.includes("gpt-oss") ? { reasoning_effort: "low" } : {}),
  } as OpenAI.Chat.Completions.ChatCompletionCreateParamsNonStreaming);
}

export async function streamChatResponse(
  messages: ChatMessage[],
  onToken: (token: string) => void,
  onComplete: () => void,
  onError: (error: Error) => void
): Promise<void> {
  try {
    const stream = await groq.chat.completions.create({
      model: GROQ_MODEL,
      messages,
      stream: true,
      ...(GROQ_MODEL.includes("gpt-oss") ? { reasoning_effort: "low" } : {}),
    } as OpenAI.Chat.Completions.ChatCompletionCreateParamsStreaming);

    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content;
      if (content) onToken(content);
    }

    onComplete();
  } catch (error: unknown) {
    onError(error instanceof Error ? error : new Error(String(error)));
  }
}
