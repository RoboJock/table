export type MemberEmailRow = {
  uid: string;
  email?: string | null;
  displayName?: string | null;
  noticesMuted?: boolean;
  role?: string | null;
  canNotice?: boolean;
};

export function cleanEmail(email: string): string {
  const trimmed = email.trim();
  if (trimmed.length === 0) return "";
  if (trimmed.length > 254) {
    throw new Error("That email is too long.");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    throw new Error("That email doesn't look right.");
  }
  return trimmed.toLowerCase();
}

export function cleanNoticeSubject(subject: string): string {
  const trimmed = subject.trim().replace(/\s+/g, " ");
  if (trimmed.length < 1 || trimmed.length > 120) {
    throw new Error("Write a subject, up to 120 characters.");
  }
  return trimmed;
}

export function cleanNoticeBody(body: string): string {
  const trimmed = body.trim();
  if (trimmed.length < 1 || trimmed.length > 2000) {
    throw new Error("Write a note, up to 2000 characters.");
  }
  return trimmed;
}

export function collectRecipientEmails(members: MemberEmailRow[]): string[] {
  const seen = new Set<string>();
  const list: string[] = [];
  for (const member of members) {
    if (member.noticesMuted) continue;
    const address = cleanEmail(typeof member.email === "string" ? member.email : "");
    if (!address || seen.has(address)) continue;
    seen.add(address);
    list.push(address);
  }
  return list;
}

export function buildNoticeEmail(input: {
  tableName: string;
  subject: string;
  body: string;
  senderName: string;
}): { subject: string; text: string; html: string } {
  const subject = cleanNoticeSubject(input.subject);
  const body = cleanNoticeBody(input.body);
  const text = [`${input.senderName} sent this from ${input.tableName}.`, "", body].join("\n");
  const html = [
    `<p>${escapeHtml(input.senderName)} sent this from ${escapeHtml(input.tableName)}.</p>`,
    `<p>${escapeHtml(body).replace(/\n/g, "<br>")}</p>`,
  ].join("");
  return { subject, text, html };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
