import type { MemberDoc, MemberRole, TableDoc } from "./types";

/** Pure stand-ins for the Deny cases in the permission brief. */

export function strangerCanReadTable(
  viewerUid: string | null,
  table: TableDoc,
  members: MemberDoc[],
): boolean {
  if (!viewerUid) return false;
  return members.some((member) => member.uid === viewerUid);
}

export function canUpdateSeatNote(
  viewerUid: string,
  targetUid: string,
  viewerRole: MemberRole | null,
): boolean {
  if (!viewerRole) return false;
  return viewerUid === targetUid;
}

/** The current owner may hand the table to someone who is already a member. */
export function canHandTableTo(
  viewerUid: string,
  table: TableDoc,
  nextOwnerId: string,
  members: MemberDoc[],
): boolean {
  if (viewerUid !== table.ownerId) return false;
  if (!nextOwnerId || nextOwnerId === table.ownerId) return false;
  return members.some((member) => member.uid === nextOwnerId && member.role === "member");
}

export function canChangeOwnerId(
  viewerUid: string,
  table: TableDoc,
  nextOwnerId: string,
  members: MemberDoc[] = [],
): boolean {
  if (nextOwnerId === table.ownerId) return true;
  return canHandTableTo(viewerUid, table, nextOwnerId, members);
}

export function canPromoteToOwner(
  viewerUid: string,
  member: MemberDoc,
  nextRole: MemberRole,
  table?: TableDoc,
): boolean {
  if (nextRole === member.role) return true;
  if (viewerUid === member.uid && member.role === "member" && nextRole === "owner") {
    return false;
  }
  if (!table || nextRole !== "owner") return false;
  return canHandTableTo(viewerUid, table, member.uid, [member]);
}

export function signedOutCanRead(): boolean {
  return false;
}

/** Pure stand-in for the Notice deny case: signed-out callers never send mail. */
export function signedOutCanSendNotice(): boolean {
  return false;
}

export function strangerCanSendNotice(
  viewerUid: string | null,
  members: MemberDoc[],
): boolean {
  if (!viewerUid) return false;
  return members.some((member) => member.uid === viewerUid);
}
