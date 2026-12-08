export type MemberRole = "owner" | "member";

export type JoinPolicy = "inviteOnly" | "firstComeFirstServe";

export type AppUser = {
  id: string;
  name: string;
  email: string;
  /** Cropped jpeg data URL, or empty when they have no picture. */
  photo: string;
};

export type TableDoc = {
  id: string;
  name: string;
  ownerId: string;
  /** Short code people use to find and join this table. */
  joinCode: string;
  /** Max people at the table, including the owner. */
  seatLimit: number;
  joinPolicy: JoinPolicy;
  /** Living member count; kept in sync on join/leave/remove. */
  memberCount: number;
  /** Soft-deleted / put away without wiping seats. */
  archived: boolean;
  /** When archived; 0 while the table is active. */
  archivedAt: number;
  createdAt: number;
  /** Shown when someone opens the table. Empty until the owner writes one. */
  welcome: string;
};

export type MemberDoc = {
  uid: string;
  displayName: string;
  role: MemberRole;
  seatNote: string;
  /** Inbox address for table notices. Empty until the member saves one. */
  email: string;
  /** When true, this seat keeps the email but skips notice emails for this table. */
  noticesMuted: boolean;
  /** Owner can turn this on so this person may invite their own friends. */
  canInvite: boolean;
  /** Owner can turn this on so this person may email the table. */
  canNotice: boolean;
  /** When true, this seat hears when someone comes or goes. */
  pingMoves: boolean;
  /** Cropped jpeg data URL copied from the account, or empty. */
  photo: string;
  joinedAt: number;
};

export type AccountTable = {
  id: string;
  name: string;
  role: MemberRole;
  archived: boolean;
};

export type FriendDoc = {
  uid: string;
  name: string;
  since: number;
};

export type FriendRequestDoc = {
  uid: string;
  name: string;
  createdAt: number;
};

export type TableInviteDoc = {
  tableId: string;
  tableName: string;
  fromUid: string;
  fromName: string;
  createdAt: number;
};

export type NoticeDoc = {
  id: string;
  subject: string;
  body: string;
  sentBy: string;
  sentAt: number;
  to: string[];
};

export type FileVisibility = "private" | "table" | "shared";

export type FileDoc = {
  id: string;
  name: string;
  ownerId: string;
  contentType: string;
  size: number;
  visibility: FileVisibility;
  sharedWith: string[];
  createdAt: number;
};

export type ActivityType =
  | "created"
  | "joined"
  | "left"
  | "removed"
  | "notice"
  | "settings"
  | "code_rotated"
  | "archived"
  | "restored"
  | "ownership";

export type ActivityDoc = {
  id: string;
  type: ActivityType;
  actorId: string;
  actorName: string;
  summary: string;
  createdAt: number;
};

export type ChatMessage = {
  id: string;
  body: string;
  authorId: string;
  authorName: string;
  createdAt: number;
  /** https link, or empty. */
  link: string;
  /** File kept for the table, or empty. */
  fileId: string;
  fileName: string;
  /** Message this one answers, or empty. */
  replyTo: string;
  replyName: string;
  replyBody: string;
  /** uid -> emoji */
  reactions: Record<string, string>;
};

/** Public peek fields stored under joinCodes/{code}. */
export type JoinCodeDoc = {
  code: string;
  tableId: string;
  name: string;
  seatLimit: number;
  memberCount: number;
  joinPolicy: JoinPolicy;
  ownerId: string;
  archived: boolean;
};

/** Who currently has this table open. Stale rows age out client-side. */
export type PresenceDoc = {
  uid: string;
  displayName: string;
  lastSeen: number;
};
