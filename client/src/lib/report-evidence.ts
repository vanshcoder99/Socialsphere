import { API_BASE_URL } from "../api/client";

export function attachmentUrl(raw: string) {
    try {
        const parsed = new URL(raw, API_BASE_URL);
        if (parsed.protocol === "https:" || parsed.protocol === "http:") return parsed.href;
    } catch {
        return undefined;
    }
}
