export type OpenRouterMessage = { role: "system" | "user" | "assistant"; content: string };

class OpenRouterError extends Error {
    constructor(message: string, readonly statusCode: number) {
        super(message);
    }
}

export async function callOpenRouter(
    messages: OpenRouterMessage[],
    { maxTokens, temperature, timeoutMs }: { maxTokens: number; temperature: number; timeoutMs: number },
) {
    const apiKey = process.env.OPENROUTER_API_KEY?.trim();
    if (!apiKey) throw new OpenRouterError("OPENROUTER_API_KEY is not configured in backend environment variables.", 503);

    const model = process.env.OPENROUTER_MODEL?.trim() || "openai/gpt-4o-mini";
    const clientUrl = (process.env.CLIENT_URL?.split(",")[0] || "https://socialsphere-zhzd.onrender.com").trim().replace(/\/$/, "");
    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
            Authorization: `Bearer ${apiKey}`,
            "HTTP-Referer": clientUrl,
            "X-Title": "SocialSphere",
            "Content-Type": "application/json",
        },
        body: JSON.stringify({ model, messages, temperature, max_tokens: maxTokens }),
        signal: AbortSignal.timeout(timeoutMs),
    });

    const data = await response.json().catch(() => null) as {
        error?: { message?: string };
        choices?: { message?: { content?: string } }[];
        model?: string;
        usage?: { total_tokens?: number };
    } | null;
    if (!response.ok) {
        const statusCode = response.status === 401 || response.status === 429 ? response.status : 502;
        throw new OpenRouterError(data?.error?.message || `OpenRouter API error (${response.status})`, statusCode);
    }

    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== "string" || !content.trim()) {
        throw new OpenRouterError("OpenRouter returned an empty completion response.", 502);
    }

    return {
        rawContent: content.trim(),
        model: data?.model || model,
        provider: "OpenRouter",
        tokensUsed: data?.usage?.total_tokens || 0,
    };
}
