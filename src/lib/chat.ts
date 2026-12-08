import type { ChatMessage, MemberRole } from "./types";

export const MAX_CHAT_LENGTH = 500;
export const CHAT_REACTIONS = ["👍", "😄", "❓", "👀"] as const;

export function toggleReaction(
  current: Record<string, string>,
  uid: string,
  emoji: string,
): Record<string, string> {
  if (!CHAT_REACTIONS.includes(emoji as (typeof CHAT_REACTIONS)[number])) {
    throw new Error("Pick one of the reactions.");
  }
  const next = { ...current };
  if (next[uid] === emoji) delete next[uid];
  else next[uid] = emoji;
  return next;
}

export function cleanChatBody(body: string): string {
  const trimmed = body.trim();
  if (trimmed.length < 1 || trimmed.length > MAX_CHAT_LENGTH) {
    throw new Error("Write a message, up to 500 characters.");
  }
  return trimmed;
}

export function cleanChatLink(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (trimmed.length > 500) throw new Error("That link is too long.");
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new Error("That link doesn't look right.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Use an http or https link.");
  }
  return url.toString();
}

export function linkify(body: string): Array<{ kind: "text" | "link"; text: string }> {
  const pattern = /https?:\/\/[^\s<>"']+/g;
  const parts: Array<{ kind: "text" | "link"; text: string }> = [];
  let last = 0;
  for (const match of body.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > last) parts.push({ kind: "text", text: body.slice(last, index) });
    parts.push({ kind: "link", text: match[0] });
    last = index + match[0].length;
  }
  if (last < body.length) parts.push({ kind: "text", text: body.slice(last) });
  if (parts.length === 0) parts.push({ kind: "text", text: body });
  return parts;
}

export function newChatId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID().replace(/-/g, "").slice(0, 20);
  }
  return `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

export function buildChatMessage(input: {
  id?: string;
  body: string;
  authorId: string;
  authorName: string;
  createdAt?: number;
  link?: string;
  fileId?: string;
  fileName?: string;
  replyTo?: string;
  replyName?: string;
  replyBody?: string;
  reactions?: Record<string, string>;
}): ChatMessage {
  const authorName = input.authorName.trim() || "Member";
  if (authorName.length > 40) {
    throw new Error("Names have to be 40 characters or shorter.");
  }
  const fileName = (input.fileName ?? "").trim();
  if (fileName.length > 80) throw new Error("Use a file name, up to 80 characters.");
  return {
    id: input.id ?? newChatId(),
    body: cleanChatBody(input.body),
    authorId: input.authorId,
    authorName,
    createdAt: input.createdAt ?? Date.now(),
    link: cleanChatLink(input.link ?? ""),
    fileId: (input.fileId ?? "").trim(),
    fileName,
    replyTo: (input.replyTo ?? "").trim().slice(0, 40),
    replyName: (input.replyName ?? "").trim().slice(0, 40),
    replyBody: (input.replyBody ?? "").trim().slice(0, 80),
    reactions: input.reactions ?? {},
  };
}

export function chatPayload(message: ChatMessage): Omit<ChatMessage, "id"> {
  const payload: Omit<ChatMessage, "id"> = {
    body: message.body,
    authorId: message.authorId,
    authorName: message.authorName,
    createdAt: message.createdAt,
    link: message.link,
    fileId: message.fileId,
    fileName: message.fileName,
    replyTo: message.replyTo || "",
    replyName: message.replyName || "",
    replyBody: message.replyBody || "",
    reactions: message.reactions ?? {},
  };
  return payload;
}

export function sortChat(messages: ChatMessage[]): ChatMessage[] {
  return [...messages].sort((a, b) => a.createdAt - b.createdAt);
}

export function canDeleteChat(
  viewerUid: string,
  role: MemberRole | null | undefined,
  message: Pick<ChatMessage, "authorId">,
): boolean {
  if (message.authorId === viewerUid) return true;
  return role === "owner";
}
