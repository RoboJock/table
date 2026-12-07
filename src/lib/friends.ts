import { cleanDisplayName, cleanEmail } from "./tables";
import type { FriendDoc, FriendRequestDoc, MemberRole, TableInviteDoc } from "./types";

export type FriendLists = {
  friends: FriendDoc[];
  incoming: FriendRequestDoc[];
  outgoing: FriendRequestDoc[];
  invites: TableInviteDoc[];
};

/** Account email, stored the way Firebase keeps it: trimmed and lowercased. */
export function friendEmailKey(email: string): string {
  const cleaned = cleanEmail(email);
  if (!cleaned) throw new Error("Enter an email first.");
  return cleaned;
}

export function mayInvite(role: MemberRole | null | undefined, canInvite: boolean): boolean {
  return role === "owner" || (role === "member" && canInvite);
}

export function inviteBlock(input: {
  role: MemberRole | null;
  canInvite: boolean;
  friends: boolean;
  seated: boolean;
  archived: boolean;
  full: boolean;
  self: boolean;
}): string | null {
  if (input.self) return "That's you.";
  if (!mayInvite(input.role, input.canInvite)) return "Only the owner can invite.";
  if (!input.friends) return "Add them as a friend first.";
  if (input.seated) return "They're already at this table.";
  if (input.archived) return "This table is inactive. Ask the owner to turn it back on.";
  if (input.full) return "This table is full.";
  return null;
}

export function friendName(name: string): string {
  return cleanDisplayName(name);
}

export function sortFriends(friends: FriendDoc[]): FriendDoc[] {
  return [...friends].sort((a, b) => a.name.localeCompare(b.name));
}
