import { initializeApp, type FirebaseApp } from "firebase/app";
import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  getAuth,
  indexedDBLocalPersistence,
  initializeAuth,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
  updateProfile,
  type Auth,
  type Unsubscribe,
  type User,
} from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  initializeFirestore,
  onSnapshot,
  onSnapshotsInSync,
  persistentLocalCache,
  persistentMultipleTabManager,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
  type Transaction,
} from "firebase/firestore";
import { activityPayload, buildActivity, sortActivity } from "./activity";
import { buildChatMessage, chatPayload, sortChat, toggleReaction } from "./chat";
import {
  buildTableExport,
  downloadTextFile,
  tableExportFilename,
  tableExportJson,
} from "./export";
import {
  assertAllowedFile,
  buildFileDoc,
  cleanFileVisibility,
  cleanSharedWith,
  filePayload,
  newFileId,
  sortFiles,
} from "./files";
import { canHandTableTo } from "./permissions";
import { cleanPhoto } from "./profile";
import {
  buildPresence,
  filterPresent,
  PRESENCE_HEARTBEAT_MS,
  presencePayload,
} from "./presence";
import {
  buildMember,
  buildTable,
  canSendNotice,
  cleanDisplayName,
  cleanEmail,
  cleanJoinCode,
  cleanJoinPolicy,
  cleanSeatLimit,
  MAX_SEATS,
  cleanSeatNote,
  cleanTableName,
  cleanWelcome,
  cleanUid,
  joinCodePayload,
  keepExistingJoinCode,
  memberPayload,
  newJoinCode,
  newTableId,
  rememberTableId,
  sortMembers,
  sortNotices,
  tableFieldsForCountBump,
  tablePayload,
} from "./tables";
import type { ConnectionState } from "./offline";
import { friendEmailKey, friendName, inviteBlock, sortFriends } from "./friends";
import type {
  ActivityDoc,
  AppUser,
  ChatMessage,
  AccountTable,
  FileDoc,
  FileVisibility,
  FriendDoc,
  FriendRequestDoc,
  JoinCodeDoc,
  JoinPolicy,
  MemberDoc,
  NoticeDoc,
  TableInviteDoc,
  PresenceDoc,
  TableDoc,
} from "./types";

export type SendNoticeResult = {
  noticeId: string;
  recipientCount: number;
};

export type TableRoomSnapshot = {
  table: TableDoc;
  members: MemberDoc[];
  me: MemberDoc;
  notices: NoticeDoc[];
  files: FileDoc[];
  activity: ActivityDoc[];
  presence: PresenceDoc[];
  messages: ChatMessage[];
};

export type Backend = {
  configured: boolean;
  subscribe(listener: (user: AppUser | null) => void): Unsubscribe | (() => void);
  watchConnection(listener: (state: ConnectionState) => void): Unsubscribe | (() => void);
  register(email: string, password: string, name: string): Promise<void>;
  signIn(email: string, password: string): Promise<void>;
  resetPassword(email: string): Promise<void>;
  signOut(): Promise<void>;
  listOwnedTables(): Promise<TableDoc[]>;
  peekTable(tableId: string): Promise<TableDoc>;
  peekJoinCode(code: string): Promise<JoinCodeDoc>;
  openTable(tableId: string): Promise<TableRoomSnapshot>;
  subscribeTableRoom(
    tableId: string,
    listener: (snapshot: TableRoomSnapshot | null, error?: Error) => void,
  ): Unsubscribe | (() => void);
  createTable(name: string, seatLimit: number, joinPolicy: JoinPolicy, welcome?: string): Promise<TableDoc>;
  updateTableSettings(
    tableId: string,
    name: string,
    seatLimit: number,
    joinPolicy: JoinPolicy,
    welcome: string,
  ): Promise<void>;
  watchLiveTables(
    tableIds: string[],
    listener: (live: Record<string, boolean>) => void,
  ): Unsubscribe | (() => void);
  rotateJoinCode(tableId: string): Promise<string>;
  archiveTable(tableId: string): Promise<void>;
  restoreTable(tableId: string): Promise<void>;
  exportTable(tableId: string): Promise<{ filename: string }>;
  deleteTable(tableId: string, memberUids: string[], noticeIds: string[]): Promise<void>;
  joinWithCode(code: string): Promise<{ tableId: string; member: MemberDoc }>;
  joinTable(tableId: string): Promise<MemberDoc>;
  removeMember(tableId: string, uid: string): Promise<void>;
  transferOwnership(tableId: string, nextOwnerUid: string): Promise<void>;
  leaveTable(tableId: string): Promise<void>;
  touchPresence(tableId: string, displayName: string): Promise<void>;
  clearPresence(tableId: string): Promise<void>;
  updateSeat(
    tableId: string,
    displayName: string,
    seatNote: string,
    email: string,
    noticesMuted: boolean,
    pingMoves: boolean,
  ): Promise<void>;
  sendChat(
    tableId: string,
    body: string,
    attachment?: {
      link?: string;
      fileId?: string;
      fileName?: string;
      replyTo?: string;
      replyName?: string;
      replyBody?: string;
    },
  ): Promise<ChatMessage>;
  reactToChat(tableId: string, messageId: string, emoji: string): Promise<void>;
  deleteChat(tableId: string, messageId: string): Promise<void>;
  sendNotice(tableId: string, subject: string, body: string): Promise<SendNoticeResult>;
  uploadFile(
    tableId: string,
    file: File,
    visibility: FileVisibility,
    sharedWith: string[],
  ): Promise<FileDoc>;
  updateFileSharing(
    tableId: string,
    fileId: string,
    visibility: FileVisibility,
    sharedWith: string[],
  ): Promise<void>;
  deleteFile(tableId: string, fileId: string): Promise<void>;
  openFile(tableId: string, fileId: string): Promise<void>;
  listFriends(): Promise<{
    friends: FriendDoc[];
    incoming: FriendRequestDoc[];
    outgoing: FriendRequestDoc[];
    invites: TableInviteDoc[];
  }>;
  requestFriend(email: string): Promise<void>;
  acceptFriend(uid: string): Promise<void>;
  declineFriend(uid: string): Promise<void>;
  cancelFriendRequest(uid: string): Promise<void>;
  inviteFriend(tableId: string, friendUid: string): Promise<void>;
  declineInvite(tableId: string): Promise<void>;
  setInvitePrivilege(tableId: string, uid: string, canInvite: boolean): Promise<void>;
  setNoticePrivilege(tableId: string, uid: string, canNotice: boolean): Promise<void>;
  updateAccount(name: string, photo: string): Promise<void>;
  changePassword(currentPassword: string, nextPassword: string): Promise<void>;
  listAccountTables(): Promise<AccountTable[]>;
};

export function firebasePublicConfig(): Record<string, string> | null {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim() ?? "";
  const authDomain = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim() ?? "";
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() ?? "";
  const appId = process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim() ?? "";
  if (!apiKey || !authDomain || !projectId || !appId) return null;
  const config: Record<string, string> = { apiKey, authDomain, projectId, appId };
  const bucket = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim();
  const sender = process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID?.trim();
  if (bucket) config.storageBucket = bucket;
  if (sender) config.messagingSenderId = sender;
  return config;
}

function friendly(error: unknown): Error {
  const code = typeof error === "object" && error && "code" in error ? String(error.code) : "";
  const text: Record<string, string> = {
    "auth/operation-not-allowed": "Email sign-in is turned off.",
    "auth/email-already-in-use": "That email already has an account. Sign in instead.",
    "auth/invalid-credential": "That email or password doesn't match.",
    "auth/wrong-password": "That password doesn't match.",
    "auth/requires-recent-login": "Sign in again, then try that.",
    "auth/invalid-email": "That email doesn't look right.",
    "auth/missing-email": "Enter your email first.",
    "auth/weak-password": "Use at least 8 characters.",
    "auth/too-many-requests": "Too many tries. Wait a minute.",
    "permission-denied": "You can't do that.",
    "not-found": "That table isn't here.",
  };
  if (code && text[code]) return new Error(text[code]);
  if (error instanceof Error && error.message) return error;
  return new Error("That didn't work. Try again.");
}

function seatRaceFriendly(error: unknown): Error {
  if (error instanceof Error && /full/i.test(error.message)) return error;
  const code = typeof error === "object" && error && "code" in error ? String(error.code) : "";
  if (code === "permission-denied") return new Error("This table is full.");
  return friendly(error);
}

function noticeWorkerUrl(): string {
  return (process.env.NEXT_PUBLIC_NOTICE_WORKER_URL ?? "").trim().replace(/\/$/, "");
}

let firebaseApp: FirebaseApp | undefined;
let auth: Auth | undefined;
let db: Firestore | undefined;

function openFirestore(app: FirebaseApp): Firestore {
  try {
    return initializeFirestore(app, {
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    });
  } catch {
    try {
      return getFirestore(app);
    } catch {
      return initializeFirestore(app, { localCache: persistentLocalCache() });
    }
  }
}

function openAuth(app: FirebaseApp): Auth {
  try {
    // Skip the redirect helper. It reads storage before the saved session is ready,
    // so the first page paints as signed out.
    return initializeAuth(app, {
      persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence],
    });
  } catch {
    return getAuth(app);
  }
}

function services() {
  const config = firebasePublicConfig();
  if (!config) throw new Error("Firebase isn't set up. Copy .env.example to .env.local.");
  firebaseApp ??= initializeApp(config);
  auth ??= openAuth(firebaseApp);
  db ??= openFirestore(firebaseApp);
  return { auth, db };
}

const FILE_CHUNK_BYTES = 600_000;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function requireUser() {
  const { auth: current } = services();
  const user = current.currentUser;
  if (!user) throw new Error("Sign in first.");
  return user;
}

function asUser(
  user: { uid: string; displayName: string | null; email: string | null },
  photo = "",
): AppUser {
  return {
    id: user.uid,
    name: user.displayName?.trim() || "Member",
    email: user.email ?? "",
    photo: cleanPhoto(photo),
  };
}

function readTable(id: string, data: Record<string, unknown>): TableDoc {
  if (typeof data.name !== "string" || typeof data.ownerId !== "string" || typeof data.createdAt !== "number") {
    throw new Error("That table is missing some details.");
  }
  const seatLimit = typeof data.seatLimit === "number" ? data.seatLimit : MAX_SEATS;
  const memberCount = typeof data.memberCount === "number" ? data.memberCount : 1;
  const joinPolicy =
    data.joinPolicy === "inviteOnly" || data.joinPolicy === "firstComeFirstServe"
      ? data.joinPolicy
      : "inviteOnly";
  const joinCode = typeof data.joinCode === "string" ? data.joinCode : "";
  const archived = data.archived === true;
  const archivedAt =
    typeof data.archivedAt === "number" ? data.archivedAt : archived ? data.createdAt : 0;
  return {
    id,
    name: data.name,
    ownerId: data.ownerId,
    joinCode,
    seatLimit,
    joinPolicy,
    memberCount,
    archived,
    archivedAt: archived ? archivedAt : 0,
    createdAt: data.createdAt,
    welcome: typeof data.welcome === "string" ? data.welcome : "",
  };
}

function readMember(uid: string, data: Record<string, unknown>): MemberDoc {
  if (
    typeof data.displayName !== "string" ||
    (data.role !== "owner" && data.role !== "member") ||
    typeof data.joinedAt !== "number"
  ) {
    throw new Error("That seat is missing some details.");
  }
  return {
    uid,
    displayName: data.displayName,
    role: data.role,
    seatNote: typeof data.seatNote === "string" ? data.seatNote : "",
    email: typeof data.email === "string" ? data.email : "",
    noticesMuted: data.noticesMuted === true,
    canInvite: data.canInvite === true,
    canNotice: data.canNotice === true,
    pingMoves: data.pingMoves !== false,
    photo: cleanPhoto(data.photo),
    joinedAt: data.joinedAt,
  };
}

function readNotice(id: string, data: Record<string, unknown>): NoticeDoc {
  if (
    typeof data.subject !== "string" ||
    typeof data.body !== "string" ||
    typeof data.sentBy !== "string" ||
    typeof data.sentAt !== "number" ||
    !Array.isArray(data.to)
  ) {
    throw new Error("That notice is missing some details.");
  }
  return {
    id,
    subject: data.subject,
    body: data.body,
    sentBy: data.sentBy,
    sentAt: data.sentAt,
    to: data.to.filter((item): item is string => typeof item === "string"),
  };
}

function readFile(id: string, data: Record<string, unknown>): FileDoc {
  if (
    typeof data.name !== "string" ||
    typeof data.ownerId !== "string" ||
    typeof data.contentType !== "string" ||
    typeof data.size !== "number" ||
    typeof data.createdAt !== "number" ||
    (data.visibility !== "private" && data.visibility !== "table" && data.visibility !== "shared") ||
    !Array.isArray(data.sharedWith)
  ) {
    throw new Error("That file is missing some details.");
  }
  return {
    id,
    name: data.name,
    ownerId: data.ownerId,
    contentType: data.contentType,
    size: data.size,
    visibility: data.visibility,
    sharedWith: data.sharedWith.filter((item): item is string => typeof item === "string"),
    createdAt: data.createdAt,
  };
}

function readActivity(id: string, data: Record<string, unknown>): ActivityDoc {
  const allowed = new Set([
    "created",
    "joined",
    "left",
    "removed",
    "notice",
    "settings",
    "code_rotated",
    "archived",
    "restored",
  ]);
  if (
    typeof data.type !== "string" ||
    !allowed.has(data.type) ||
    typeof data.actorId !== "string" ||
    typeof data.actorName !== "string" ||
    typeof data.summary !== "string" ||
    typeof data.createdAt !== "number"
  ) {
    throw new Error("That update is missing some details.");
  }
  return {
    id,
    type: data.type as ActivityDoc["type"],
    actorId: data.actorId,
    actorName: data.actorName,
    summary: data.summary,
    createdAt: data.createdAt,
  };
}

function readPresence(uid: string, data: Record<string, unknown>): PresenceDoc {
  if (typeof data.displayName !== "string" || typeof data.lastSeen !== "number") {
    throw new Error("That presence update is missing some details.");
  }
  return {
    uid,
    displayName: data.displayName,
    lastSeen: data.lastSeen,
  };
}

function readChat(id: string, data: Record<string, unknown>): ChatMessage {
  if (
    typeof data.body !== "string" ||
    typeof data.authorId !== "string" ||
    typeof data.authorName !== "string" ||
    typeof data.createdAt !== "number"
  ) {
    throw new Error("That message is missing some details.");
  }
  return {
    id,
    body: data.body,
    authorId: data.authorId,
    authorName: data.authorName,
    createdAt: data.createdAt,
    link: typeof data.link === "string" ? data.link : "",
    fileId: typeof data.fileId === "string" ? data.fileId : "",
    fileName: typeof data.fileName === "string" ? data.fileName : "",
    replyTo: typeof data.replyTo === "string" ? data.replyTo : "",
    replyName: typeof data.replyName === "string" ? data.replyName : "",
    replyBody: typeof data.replyBody === "string" ? data.replyBody : "",
    reactions: readReactions(data.reactions),
  };
}

function readReactions(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object") return {};
  const next: Record<string, string> = {};
  for (const [uid, emoji] of Object.entries(value as Record<string, unknown>)) {
    if (typeof emoji === "string" && emoji) next[uid] = emoji;
  }
  return next;
}

function readJoinCode(code: string, data: Record<string, unknown>): JoinCodeDoc {
  if (
    typeof data.tableId !== "string" ||
    typeof data.name !== "string" ||
    typeof data.ownerId !== "string" ||
    typeof data.seatLimit !== "number" ||
    typeof data.memberCount !== "number" ||
    (data.joinPolicy !== "inviteOnly" && data.joinPolicy !== "firstComeFirstServe")
  ) {
    throw new Error("No table with that code.");
  }
  return {
    code,
    tableId: data.tableId,
    name: data.name,
    ownerId: data.ownerId,
    seatLimit: data.seatLimit,
    memberCount: data.memberCount,
    joinPolicy: data.joinPolicy,
    archived: data.archived === true,
  };
}

async function listAccessibleFiles(store: Firestore, tableId: string, uid: string): Promise<FileDoc[]> {
  const filesRef = collection(store, "tables", tableId, "files");
  const [owned, tableWide, shared] = await Promise.all([
    getDocs(query(filesRef, where("ownerId", "==", uid))),
    getDocs(query(filesRef, where("visibility", "==", "table"))),
    getDocs(query(filesRef, where("visibility", "==", "shared"), where("sharedWith", "array-contains", uid))),
  ]);
  const map = new Map<string, FileDoc>();
  for (const snap of [...owned.docs, ...tableWide.docs, ...shared.docs]) {
    map.set(snap.id, readFile(snap.id, snap.data()));
  }
  return sortFiles([...map.values()]);
}

async function allocateJoinCode(store: Firestore, exclude?: string): Promise<string> {
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const code = newJoinCode();
    if (exclude && code === exclude) continue;
    const snap = await getDoc(doc(store, "joinCodes", code));
    if (!snap.exists()) return code;
  }
  throw new Error("Couldn't make a join code. Try again.");
}

function writeActivityInTx(
  tx: Transaction,
  store: Firestore,
  tableId: string,
  activity: ActivityDoc,
) {
  tx.set(doc(store, "tables", tableId, "activity", activity.id), activityPayload(activity));
}

async function writeActivity(store: Firestore, tableId: string, activity: ActivityDoc) {
  await setDoc(doc(store, "tables", tableId, "activity", activity.id), activityPayload(activity));
}

async function syncJoinCodeDoc(store: Firestore, table: TableDoc) {
  if (!table.joinCode) return;
  await setDoc(doc(store, "joinCodes", table.joinCode), joinCodePayload(table));
}

async function readTableFresh(
  store: Firestore,
  tableId: string,
): Promise<{ table: TableDoc; fromServer: boolean } | null> {
  const ref = doc(store, "tables", tableId);
  try {
    const snap = await getDocFromServer(ref);
    if (!snap.exists()) return null;
    return { table: readTable(snap.id, snap.data()), fromServer: true };
  } catch {
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    return { table: readTable(snap.id, snap.data()), fromServer: false };
  }
}

const joinCodeMints = new Map<string, Promise<TableDoc>>();

async function ensureTableJoinCode(
  store: Firestore,
  table: TableDoc,
  ownerUid: string,
): Promise<TableDoc> {
  if (table.ownerId !== ownerUid) return table;
  const freshRead = await readTableFresh(store, table.id);
  let next = freshRead?.table ?? table;
  const raw = await getDoc(doc(store, "tables", table.id));
  const data = raw.data() ?? {};
  if (!("archived" in data) || !("archivedAt" in data)) {
    next = { ...next, archived: false, archivedAt: 0 };
    if (next.joinCode) {
      await updateDoc(doc(store, "tables", table.id), tablePayload(next));
    }
  }
  if (next.joinCode) {
    const codeSnap = await getDoc(doc(store, "joinCodes", next.joinCode));
    if (!codeSnap.exists()) {
      await syncJoinCodeDoc(store, next);
    } else if (
      codeSnap.data()?.archived !== next.archived ||
      codeSnap.data()?.ownerId !== next.ownerId
    ) {
      await syncJoinCodeDoc(store, next);
    }
    return next;
  }
  const inflight = joinCodeMints.get(table.id);
  if (inflight) return inflight;
  const mint = (async () => {
    const againRead = await readTableFresh(store, table.id);
    const again = againRead?.table ?? next;
    if (again.joinCode || !againRead?.fromServer) return again;
    const minted = {
      ...again,
      joinCode: keepExistingJoinCode(again.joinCode, await allocateJoinCode(store)),
    };
    await updateDoc(doc(store, "tables", minted.id), tablePayload(minted));
    await syncJoinCodeDoc(store, minted);
    return minted;
  })();
  joinCodeMints.set(table.id, mint);
  try {
    return await mint;
  } finally {
    joinCodeMints.delete(table.id);
  }
}

function notConfiguredBackend(): Backend {
  const missing = () => {
    throw new Error("Firebase isn't set up. Copy .env.example to .env.local.");
  };
  return {
    configured: false,
    subscribe(listener) {
      listener(null);
      return () => undefined;
    },
    watchConnection(listener) {
      listener({ online: true, synced: true });
      return () => undefined;
    },
    async register() {
      missing();
    },
    async signIn() {
      missing();
    },
    async resetPassword() {
      missing();
    },
    async signOut() {
      return;
    },
    async listOwnedTables() {
      return [];
    },
    async peekTable() {
      missing();
      return undefined as never;
    },
    async peekJoinCode() {
      missing();
      return undefined as never;
    },
    async openTable() {
      missing();
      return undefined as never;
    },
    subscribeTableRoom(_tableId, listener) {
      listener(null, new Error("Firebase isn't set up. Copy .env.example to .env.local."));
      return () => undefined;
    },
    async createTable() {
      missing();
      return undefined as never;
    },
    watchLiveTables(_tableIds, listener) {
      listener({});
      return () => undefined;
    },
    async updateTableSettings() {
      missing();
    },
    async rotateJoinCode() {
      missing();
      return undefined as never;
    },
    async archiveTable() {
      missing();
    },
    async restoreTable() {
      missing();
    },
    async exportTable() {
      missing();
      return undefined as never;
    },
    async deleteTable() {
      missing();
    },
    async joinWithCode() {
      missing();
      return undefined as never;
    },
    async joinTable() {
      missing();
      return undefined as never;
    },
    async removeMember() {
      missing();
    },
    async transferOwnership() {
      missing();
    },
    async leaveTable() {
      missing();
    },
    async touchPresence() {
      missing();
    },
    async clearPresence() {
      missing();
    },
    async updateSeat() {
      missing();
    },
    async sendChat() {
      missing();
      return undefined as never;
    },
    async deleteChat() {
      missing();
    },
    async reactToChat() {
      missing();
    },
    async sendNotice() {
      missing();
      return undefined as never;
    },
    async uploadFile() {
      missing();
      return undefined as never;
    },
    async updateFileSharing() {
      missing();
    },
    async deleteFile() {
      missing();
    },
    async openFile() {
      missing();
    },
    async listFriends() {
      return { friends: [], incoming: [], outgoing: [], invites: [] };
    },
    async requestFriend() {
      missing();
    },
    async acceptFriend() {
      missing();
    },
    async declineFriend() {
      missing();
    },
    async cancelFriendRequest() {
      missing();
    },
    async inviteFriend() {
      missing();
    },
    async declineInvite() {
      missing();
    },
    async setInvitePrivilege() {
      missing();
    },
    async setNoticePrivilege() {
      missing();
    },
    async updateAccount() {
      missing();
    },
    async changePassword() {
      missing();
    },
    async listAccountTables() {
      return [];
    },
  };
}

async function ensureAccount(
  store: Firestore,
  user: { uid: string; displayName: string | null; email: string | null },
) {
  const name = friendName(user.displayName?.trim() || "Member");
  await setDoc(doc(store, "users", user.uid), { name }, { merge: true });
  const email = user.email?.trim() ?? "";
  if (!email) return;
  await setDoc(doc(store, "userEmails", friendEmailKey(email)), { uid: user.uid, name });
}

async function accountPhoto(store: Firestore, uid: string): Promise<string> {
  try {
    const snap = await getDoc(doc(store, "users", uid));
    return cleanPhoto(snap.data()?.photo);
  } catch {
    return "";
  }
}

async function rememberSeat(
  store: Firestore,
  uid: string,
  tableId: string,
  name: string,
  role: "owner" | "member",
) {
  await setDoc(doc(store, "users", uid, "seats", tableId), { name, role });
}

export function createBackend(): Backend {
  if (firebasePublicConfig() === null) return notConfiguredBackend();

  return {
    configured: true,
    subscribe(listener) {
      const config = firebasePublicConfig();
      if (!config) {
        listener(null);
        return () => undefined;
      }
      firebaseApp ??= initializeApp(config);
      auth ??= openAuth(firebaseApp);
      const current = auth;
      let stopProfile: () => void = () => undefined;
      const publish = (user: User | null) => {
        const signedIn = user ?? current.currentUser;
        if (!signedIn) {
          stopProfile();
          stopProfile = () => undefined;
          listener(null);
          return;
        }
        listener(asUser(signedIn));
        const { db: store } = services();
        void ensureAccount(store, signedIn).catch(() => undefined);
        stopProfile();
        stopProfile = onSnapshot(
          doc(store, "users", signedIn.uid),
          (snap) =>
            listener(asUser(signedIn, typeof snap.data()?.photo === "string" ? snap.data()?.photo : "")),
          () => listener(asUser(signedIn)),
        );
      };
      const stopAuth = onAuthStateChanged(current, publish);
      return () => {
        stopProfile();
        stopAuth();
      };
    },
    watchConnection(listener) {
      if (typeof window === "undefined") {
        listener({ online: true, synced: true });
        return () => undefined;
      }
      const { db: store } = services();
      let online = navigator.onLine;
      let synced = true;
      const emit = () => listener({ online, synced });
      const markOnline = () => {
        online = true;
        emit();
      };
      const markOffline = () => {
        online = false;
        synced = false;
        emit();
      };
      window.addEventListener("online", markOnline);
      window.addEventListener("offline", markOffline);
      const stopSync = onSnapshotsInSync(store, () => {
        if (online) synced = true;
        emit();
      });
      emit();
      return () => {
        window.removeEventListener("online", markOnline);
        window.removeEventListener("offline", markOffline);
        stopSync();
      };
    },
    async register(email, password, name) {
      try {
        const { auth: current } = services();
        const display = cleanDisplayName(name);
        if (password.length < 8) throw new Error("Use at least 8 characters.");
        const created = await createUserWithEmailAndPassword(current, email.trim(), password);
        await updateProfile(created.user, { displayName: display });
      } catch (error) {
        throw friendly(error);
      }
    },
    async signIn(email, password) {
      try {
        const { auth: current } = services();
        await signInWithEmailAndPassword(current, email.trim(), password);
      } catch (error) {
        throw friendly(error);
      }
    },
    async resetPassword(email) {
      const address = email.trim();
      if (!address) throw new Error("Enter your email first.");
      try {
        const { auth: current } = services();
        await sendPasswordResetEmail(current, address);
      } catch (error) {
        const code = typeof error === "object" && error && "code" in error ? String(error.code) : "";
        // Same reply either way, so this does not say whether the email has an account.
        if (code === "auth/user-not-found") return;
        throw friendly(error);
      }
    },
    async signOut() {
      try {
        const { auth: current } = services();
        await signOut(current);
      } catch (error) {
        throw friendly(error);
      }
    },
    async listOwnedTables() {
      try {
        const user = requireUser();
        const { db: store } = services();
        const snap = await getDocs(query(collection(store, "tables"), where("ownerId", "==", user.uid)));
        return snap.docs
          .map((item) => readTable(item.id, item.data()))
          .sort((a, b) => b.createdAt - a.createdAt);
      } catch (error) {
        throw friendly(error);
      }
    },
    async peekTable(tableId) {
      try {
        requireUser();
        const { db: store } = services();
        const id = tableId.trim();
        if (!id) throw new Error("Choose a table id.");
        const tableSnap = await getDoc(doc(store, "tables", id));
        if (!tableSnap.exists()) {
          throw new Error("That table isn't here.");
        }
        const table = readTable(tableSnap.id, tableSnap.data());
        if (table.joinPolicy !== "firstComeFirstServe") {
          throw new Error("This table is invite only. Use the join code.");
        }
        return table;
      } catch (error) {
        throw friendly(error);
      }
    },
    async peekJoinCode(code) {
      try {
        requireUser();
        const { db: store } = services();
        const normalized = cleanJoinCode(code);
        const snap = await getDoc(doc(store, "joinCodes", normalized));
        if (!snap.exists()) throw new Error("No table with that code.");
        const peeked = readJoinCode(normalized, snap.data());
        if (peeked.archived) {
          throw new Error("This table is inactive. Ask the owner to turn it back on.");
        }
        return peeked;
      } catch (error) {
        throw friendly(error);
      }
    },
    async openTable(tableId) {
      try {
        const user = requireUser();
        const { db: store } = services();
        const id = tableId.trim();
        if (!id) throw new Error("Choose a table id.");
        const tableRef = doc(store, "tables", id);
        const tableSnap = await getDoc(tableRef);
        if (!tableSnap.exists()) throw new Error("That table isn't here, or you're not at it.");
        let table = readTable(tableSnap.id, tableSnap.data());
        const membersSnap = await getDocs(collection(store, "tables", id, "members"));
        const members = sortMembers(membersSnap.docs.map((item) => readMember(item.id, item.data())));
        const me = members.find((member) => member.uid === user.uid);
        if (!me) throw new Error("You're not at this table.");
        table = await ensureTableJoinCode(store, table, user.uid);
        const noticesSnap = await getDocs(collection(store, "tables", id, "notices"));
        const notices = sortNotices(noticesSnap.docs.map((item) => readNotice(item.id, item.data())));
        const activitySnap = await getDocs(collection(store, "tables", id, "activity"));
        const activity = sortActivity(activitySnap.docs.map((item) => readActivity(item.id, item.data())));
        const messagesSnap = await getDocs(collection(store, "tables", id, "messages"));
        const messages = sortChat(messagesSnap.docs.map((item) => readChat(item.id, item.data())));
        const presenceSnap = await getDocs(collection(store, "tables", id, "presence"));
        const presence = filterPresent(
          presenceSnap.docs.map((item) => readPresence(item.id, item.data())),
        );
        const files = await listAccessibleFiles(store, id, user.uid);
        rememberTableId(user.uid, id);
        return { table, members, me, notices, files, activity, presence, messages };
      } catch (error) {
        throw friendly(error);
      }
    },
    subscribeTableRoom(tableId, listener) {
      try {
        const user = requireUser();
        const { db: store } = services();
        const id = tableId.trim();
        if (!id) {
          listener(null, new Error("Choose a table id."));
          return () => undefined;
        }

        let table: TableDoc | null = null;
        let members: MemberDoc[] = [];
        let notices: NoticeDoc[] = [];
        let activity: ActivityDoc[] = [];
        let messages: ChatMessage[] = [];
        let presence: PresenceDoc[] = [];
        let files: FileDoc[] = [];
        let readyFlags = {
          table: false,
          members: false,
          notices: false,
          activity: false,
          messages: false,
          presence: false,
          files: false,
        };
        let heartbeatTimer: number | undefined;
        let presenceName = user.displayName?.trim() || "Member";
        let ensuredJoinCode = false;
        let syncedSeat = false;

        const publish = () => {
          if (
            !readyFlags.table ||
            !readyFlags.members ||
            !readyFlags.notices ||
            !readyFlags.activity ||
            !readyFlags.messages ||
            !readyFlags.presence ||
            !readyFlags.files
          ) {
            return;
          }
          if (!table) {
            listener(null, new Error("That table isn't here, or you're not at it."));
            return;
          }
          const me = members.find((member) => member.uid === user.uid);
          if (!me) {
            listener(null, new Error("You are not a member of this table."));
            return;
          }
          presenceName = me.displayName;
          rememberTableId(user.uid, id);
          if (!syncedSeat) {
            syncedSeat = true;
            const seatName = table.name;
            const seatRole = me.role;
            const seatPhoto = me.photo;
            void rememberSeat(store, user.uid, id, seatName, seatRole).catch(() => undefined);
            void accountPhoto(store, user.uid).then((photo) => {
              if (photo === seatPhoto) return;
              return updateDoc(doc(store, "tables", id, "members", user.uid), { photo });
            }).catch(() => undefined);
          }
          listener({
            table,
            members,
            me,
            notices,
            files,
            activity,
            presence: filterPresent(presence),
            messages,
          });
        };

        const beat = () => {
          void setDoc(
            doc(store, "tables", id, "presence", user.uid),
            presencePayload(buildPresence({ uid: user.uid, displayName: presenceName })),
          ).catch(() => {
            // Presence is best-effort; room still works if a beat fails.
          });
        };

        const unsubs = [
          onSnapshot(
            doc(store, "tables", id),
            (snap) => {
              readyFlags.table = true;
              if (!snap.exists()) {
                table = null;
                publish();
                return;
              }
              table = readTable(snap.id, snap.data());
              publish();
              if (!ensuredJoinCode && table.ownerId === user.uid) {
                ensuredJoinCode = true;
                void ensureTableJoinCode(store, table, user.uid)
                  .then((ensured) => {
                    if (!table) return;
                    if (table.joinCode && table.joinCode !== ensured.joinCode) return;
                    if (
                      table.joinCode === ensured.joinCode &&
                      table.archived === ensured.archived &&
                      table.archivedAt === ensured.archivedAt
                    ) {
                      return;
                    }
                    table = {
                      ...table,
                      joinCode: ensured.joinCode,
                      archived: ensured.archived,
                      archivedAt: ensured.archivedAt,
                    };
                    publish();
                  })
                  .catch(() => undefined);
              }
            },
            (error) => listener(null, friendly(error)),
          ),
          onSnapshot(
            collection(store, "tables", id, "members"),
            (snap) => {
              readyFlags.members = true;
              members = sortMembers(snap.docs.map((item) => readMember(item.id, item.data())));
              publish();
            },
            (error) => listener(null, friendly(error)),
          ),
          onSnapshot(
            collection(store, "tables", id, "notices"),
            (snap) => {
              readyFlags.notices = true;
              notices = sortNotices(snap.docs.map((item) => readNotice(item.id, item.data())));
              publish();
            },
            (error) => listener(null, friendly(error)),
          ),
          onSnapshot(
            collection(store, "tables", id, "activity"),
            (snap) => {
              readyFlags.activity = true;
              activity = sortActivity(snap.docs.map((item) => readActivity(item.id, item.data())));
              publish();
            },
            (error) => listener(null, friendly(error)),
          ),
          onSnapshot(
            collection(store, "tables", id, "messages"),
            (snap) => {
              readyFlags.messages = true;
              messages = sortChat(snap.docs.map((item) => readChat(item.id, item.data())));
              publish();
            },
            (error) => listener(null, friendly(error)),
          ),
          onSnapshot(
            collection(store, "tables", id, "presence"),
            (snap) => {
              readyFlags.presence = true;
              presence = snap.docs.map((item) => readPresence(item.id, item.data()));
              publish();
            },
            (error) => listener(null, friendly(error)),
          ),
        ];

        const refreshFiles = () => {
          void listAccessibleFiles(store, id, user.uid)
            .then((next) => {
              readyFlags.files = true;
              files = next;
              publish();
            })
            .catch((error) => listener(null, friendly(error)));
        };
        refreshFiles();
        const filesTimer = window.setInterval(refreshFiles, 15_000);
        beat();
        heartbeatTimer = window.setInterval(beat, PRESENCE_HEARTBEAT_MS);
        // Re-filter stale heartbeats even when Firestore has no new writes.
        const staleTimer = window.setInterval(() => {
          if (readyFlags.presence) publish();
        }, 10_000);

        return () => {
          for (const unsub of unsubs) unsub();
          window.clearInterval(filesTimer);
          window.clearInterval(staleTimer);
          if (heartbeatTimer !== undefined) window.clearInterval(heartbeatTimer);
          void deleteDoc(doc(store, "tables", id, "presence", user.uid)).catch(() => {
            // Leaving the page should not surface presence cleanup errors.
          });
        };
      } catch (error) {
        listener(null, friendly(error));
        return () => undefined;
      }
    },
    watchLiveTables(tableIds, listener) {
      const { db: store } = services();
      const live: Record<string, boolean> = {};
      const ids = [...new Set(tableIds.map((id) => id.trim()).filter(Boolean))];
      if (ids.length === 0) {
        listener({});
        return () => undefined;
      }
      const unsubs = ids.map((id) =>
        onSnapshot(
          collection(store, "tables", id, "presence"),
          (snap) => {
            const rows = snap.docs.flatMap((item) => {
              const data = item.data();
              if (typeof data.displayName !== "string" || typeof data.lastSeen !== "number") return [];
              return [{ uid: item.id, displayName: data.displayName, lastSeen: data.lastSeen }];
            });
            live[id] = filterPresent(rows).length > 0;
            listener({ ...live });
          },
          () => {
            live[id] = false;
            listener({ ...live });
          },
        ),
      );
      return () => {
        for (const unsub of unsubs) unsub();
      };
    },
    async createTable(name, seatLimit, joinPolicy, welcome = "") {
      try {
        const user = requireUser();
        const { db: store } = services();
        const joinCode = await allocateJoinCode(store);
        const table = buildTable({
          id: newTableId(),
          name,
          ownerId: user.uid,
          seatLimit,
          joinPolicy,
          joinCode,
          memberCount: 1,
          welcome,
        });
        const member = buildMember({
          uid: user.uid,
          displayName: user.displayName?.trim() || "Owner",
          role: "owner",
          seatNote: "",
          email: user.email ?? "",
          photo: await accountPhoto(store, user.uid),
        });
        const activity = buildActivity({
          type: "created",
          actorId: user.uid,
          actorName: member.displayName,
          summary: `${member.displayName} created this table.`,
        });
        const tableRef = doc(store, "tables", table.id);
        const memberRef = doc(store, "tables", table.id, "members", member.uid);
        const codeRef = doc(store, "joinCodes", table.joinCode);
        await setDoc(tableRef, tablePayload(table));
        try {
          await setDoc(memberRef, memberPayload(member));
          await setDoc(codeRef, joinCodePayload(table));
          await writeActivity(store, table.id, activity);
          await rememberSeat(store, user.uid, table.id, table.name, "owner");
        } catch (error) {
          try {
            await deleteDoc(codeRef);
          } catch {
            // ignore
          }
          try {
            await deleteDoc(memberRef);
          } catch {
            // ignore
          }
          try {
            await deleteDoc(tableRef);
          } catch {
            // ignore
          }
          throw error;
        }
        rememberTableId(user.uid, table.id);
        return table;
      } catch (error) {
        throw friendly(error);
      }
    },
    async updateTableSettings(tableId, name, seatLimit, joinPolicy, welcome) {
      try {
        const user = requireUser();
        const { db: store } = services();
        const opened = await this.openTable(tableId);
        if (opened.me.role !== "owner") throw new Error("Only the owner can change table settings.");
        if (opened.table.archived) {
          throw new Error("Turn this table on before changing settings.");
        }
        const nextLimit = cleanSeatLimit(seatLimit);
        if (nextLimit < opened.table.memberCount) {
          throw new Error("There are already more people than that.");
        }
        const next: TableDoc = {
          ...opened.table,
          name: cleanTableName(name),
          seatLimit: nextLimit,
          joinPolicy: cleanJoinPolicy(joinPolicy),
          welcome: cleanWelcome(welcome),
          archived: false,
          archivedAt: 0,
        };
        await updateDoc(doc(store, "tables", opened.table.id), tablePayload(next));
        await syncJoinCodeDoc(store, next);
        await writeActivity(
          store,
          opened.table.id,
          buildActivity({
            type: "settings",
            actorId: user.uid,
            actorName: opened.me.displayName,
            summary: `${opened.me.displayName} changed the settings.`,
          }),
        );
        rememberTableId(user.uid, opened.table.id);
      } catch (error) {
        throw friendly(error);
      }
    },
    async rotateJoinCode(tableId) {
      try {
        const user = requireUser();
        const { db: store } = services();
        const opened = await this.openTable(tableId);
        if (opened.me.role !== "owner") throw new Error("Only the owner can make a new join code.");
        if (opened.table.archived) {
          throw new Error("Turn this table on before making a new join code.");
        }
        const nextCode = await allocateJoinCode(store, opened.table.joinCode);
        const next = { ...opened.table, joinCode: nextCode };
        // The code record can only be created after the table document points at it.
        await updateDoc(doc(store, "tables", opened.table.id), tablePayload(next));
        await setDoc(doc(store, "joinCodes", nextCode), joinCodePayload(next));
        if (opened.table.joinCode && opened.table.joinCode !== nextCode) {
          try {
            await deleteDoc(doc(store, "joinCodes", opened.table.joinCode));
          } catch {
            // The old code record may already be gone.
          }
        }
        await writeActivity(
          store,
          opened.table.id,
          buildActivity({
            type: "code_rotated",
            actorId: user.uid,
            actorName: opened.me.displayName,
            summary: `${opened.me.displayName} made a new join code.`,
          }),
        );
        return nextCode;
      } catch (error) {
        throw friendly(error);
      }
    },
    async archiveTable(tableId) {
      try {
        const user = requireUser();
        const { db: store } = services();
        const opened = await this.openTable(tableId);
        if (opened.me.role !== "owner") throw new Error("Only the owner can turn this table off.");
        if (opened.table.archived) throw new Error("This table is already inactive.");
        const next: TableDoc = {
          ...opened.table,
          archived: true,
          archivedAt: Date.now(),
        };
        await updateDoc(doc(store, "tables", opened.table.id), tablePayload(next));
        await syncJoinCodeDoc(store, next);
        await writeActivity(
          store,
          opened.table.id,
          buildActivity({
            type: "archived",
            actorId: user.uid,
            actorName: opened.me.displayName,
            summary: `${opened.me.displayName} marked this table inactive.`,
          }),
        );
      } catch (error) {
        throw friendly(error);
      }
    },
    async restoreTable(tableId) {
      try {
        const user = requireUser();
        const { db: store } = services();
        const opened = await this.openTable(tableId);
        if (opened.me.role !== "owner") throw new Error("Only the owner can turn this table on.");
        if (!opened.table.archived) throw new Error("This table is already active.");
        const next: TableDoc = {
          ...opened.table,
          archived: false,
          archivedAt: 0,
        };
        await updateDoc(doc(store, "tables", opened.table.id), tablePayload(next));
        await syncJoinCodeDoc(store, next);
        await writeActivity(
          store,
          opened.table.id,
          buildActivity({
            type: "restored",
            actorId: user.uid,
            actorName: opened.me.displayName,
            summary: `${opened.me.displayName} marked this table active.`,
          }),
        );
      } catch (error) {
        throw friendly(error);
      }
    },
    async exportTable(tableId) {
      try {
        const opened = await this.openTable(tableId);
        const exportedAt = Date.now();
        const payload = buildTableExport({
          table: opened.table,
          members: opened.members,
          notices: opened.notices,
          activity: opened.activity,
          files: opened.files,
          messages: opened.messages,
          exportedAt,
        });
        const filename = tableExportFilename(opened.table, exportedAt);
        downloadTextFile(filename, tableExportJson(payload));
        return { filename };
      } catch (error) {
        throw friendly(error);
      }
    },
    async deleteTable(tableId, memberUids, noticeIds) {
      try {
        const user = requireUser();
        const { db: store } = services();
        const opened = await this.openTable(tableId);
        if (opened.me.role !== "owner" || opened.table.ownerId !== user.uid) {
          throw new Error("Only the owner can delete this table.");
        }
        const id = opened.table.id;
        const [activitySnap, messagesSnap, presenceSnap] = await Promise.all([
          getDocs(collection(store, "tables", id, "activity")),
          getDocs(collection(store, "tables", id, "messages")),
          getDocs(collection(store, "tables", id, "presence")),
        ]);
        let fileRefs: ReturnType<typeof doc>[] = [];
        let partRefs: ReturnType<typeof doc>[] = [];
        try {
          const filesSnap = await getDocs(collection(store, "tables", id, "files"));
          fileRefs = filesSnap.docs.map((item) => item.ref);
          const partSnaps = await Promise.all(
            filesSnap.docs.map((item) => getDocs(collection(item.ref, "parts"))),
          );
          partRefs = partSnaps.flatMap((snap) => snap.docs.map((item) => item.ref));
        } catch {
          fileRefs = [];
          partRefs = [];
        }
        const commitDeletes = async (refs: ReturnType<typeof doc>[]) => {
          for (let index = 0; index < refs.length; index += 400) {
            const batch = writeBatch(store);
            for (const ref of refs.slice(index, index + 400)) batch.delete(ref);
            if (refs.slice(index, index + 400).length > 0) await batch.commit();
          }
        };
        // Chat and presence still require a seat to exist when the rules run.
        await commitDeletes([
          ...messagesSnap.docs.map((item) => item.ref),
          ...presenceSnap.docs.map((item) => item.ref),
        ]);
        try {
          await commitDeletes(partRefs);
          await commitDeletes(fileRefs);
        } catch {
          // A private file must not keep the table.
        }
        const rest = [
          ...memberUids.flatMap((uid) => [
            doc(store, "tables", id, "members", uid),
            doc(store, "users", uid, "seats", id),
          ]),
          ...noticeIds.map((noticeId) => doc(store, "tables", id, "notices", noticeId)),
          ...activitySnap.docs.map((item) => item.ref),
        ];
        if (opened.table.joinCode) {
          rest.push(doc(store, "joinCodes", opened.table.joinCode));
        }
        // Leave the table document until these deletes pass. Deleting it in the
        // same batch makes the owner check fail.
        await commitDeletes(rest);
        await deleteDoc(doc(store, "tables", id));
      } catch (error) {
        throw friendly(error);
      }
    },
    async joinWithCode(code) {
      try {
        const peeked = await this.peekJoinCode(code);
        const member = await this.joinTable(peeked.tableId);
        return { tableId: peeked.tableId, member };
      } catch (error) {
        throw seatRaceFriendly(error);
      }
    },
    async joinTable(tableId) {
      try {
        const user = requireUser();
        const { db: store } = services();
        const id = tableId.trim();
        if (!id) throw new Error("Choose a table id.");
        const photo = await accountPhoto(store, user.uid);

        const member = await runTransaction(store, async (tx) => {
          const tableRef = doc(store, "tables", id);
          const tableSnap = await tx.get(tableRef);
          if (!tableSnap.exists()) {
            throw new Error("That table isn't here.");
          }
          const table = readTable(tableSnap.id, tableSnap.data());
          if (table.archived) {
            throw new Error("This table is inactive. Ask the owner to turn it back on.");
          }
          const memberRef = doc(store, "tables", table.id, "members", user.uid);
          const existing = await tx.get(memberRef);
          if (existing.exists()) throw new Error("You're already at this table.");
          if (table.memberCount >= table.seatLimit) {
            throw new Error("This table is full.");
          }

          const next = buildMember({
            uid: user.uid,
            displayName: user.displayName?.trim() || "Member",
            role: "member",
            seatNote: "",
            email: user.email ?? "",
            photo,
          });
          const bumped = tableFieldsForCountBump(table, table.memberCount + 1);
          tx.set(memberRef, memberPayload(next));
          tx.update(tableRef, bumped);
          writeActivityInTx(
            tx,
            store,
            table.id,
            buildActivity({
              type: "joined",
              actorId: user.uid,
              actorName: next.displayName,
              summary: `${next.displayName} took a seat.`,
            }),
          );
          return next;
        });

        const tableSnap = await getDoc(doc(store, "tables", id));
        if (tableSnap.exists()) {
          await syncJoinCodeDoc(store, readTable(tableSnap.id, tableSnap.data()));
        }
        rememberTableId(user.uid, id);
        if (tableSnap.exists()) {
          const joined = readTable(tableSnap.id, tableSnap.data());
          await rememberSeat(store, user.uid, id, joined.name, "member");
        }
        return member;
      } catch (error) {
        throw seatRaceFriendly(error);
      }
    },
    async removeMember(tableId, uid) {
      try {
        const user = requireUser();
        const { db: store } = services();
        const target = cleanUid(uid);
        const opened = await this.openTable(tableId);
        if (opened.me.role !== "owner") throw new Error("Only the owner can remove members.");
        const targetMember = opened.members.find((member) => member.uid === target);
        await writeActivity(
          store,
          opened.table.id,
          buildActivity({
            type: "removed",
            actorId: user.uid,
            actorName: opened.me.displayName,
            summary: `${opened.me.displayName} removed ${targetMember?.displayName ?? "a member"}.`,
          }),
        );
        try {
          await deleteDoc(doc(store, "tables", opened.table.id, "presence", target));
        } catch {
          // Presence may already be gone.
        }
        await runTransaction(store, async (tx) => {
          const tableRef = doc(store, "tables", tableId.trim());
          const tableSnap = await tx.get(tableRef);
          if (!tableSnap.exists()) throw new Error("That table isn't here.");
          const table = readTable(tableSnap.id, tableSnap.data());
          if (table.ownerId !== user.uid) throw new Error("Only the owner can remove members.");
          if (target === table.ownerId) {
            throw new Error("You can't remove the owner.");
          }
          const memberRef = doc(store, "tables", table.id, "members", target);
          const memberSnap = await tx.get(memberRef);
          if (!memberSnap.exists()) throw new Error("That person isn't at this table.");
          tx.delete(memberRef);
          tx.update(tableRef, tableFieldsForCountBump(table, Math.max(1, table.memberCount - 1)));
        });
        const tableSnap = await getDoc(doc(store, "tables", tableId.trim()));
        if (tableSnap.exists()) {
          await syncJoinCodeDoc(store, readTable(tableSnap.id, tableSnap.data()));
        }
        await deleteDoc(doc(store, "users", target, "seats", tableId.trim())).catch(() => undefined);
      } catch (error) {
        throw friendly(error);
      }
    },
    async transferOwnership(tableId, nextOwnerUid) {
      try {
        const user = requireUser();
        const { db: store } = services();
        const targetUid = cleanUid(nextOwnerUid);
        const opened = await this.openTable(tableId);
        if (!canHandTableTo(user.uid, opened.table, targetUid, opened.members)) {
          throw new Error("Only the owner can hand the table to someone who's already here.");
        }
        const named = opened.members.find((member) => member.uid === targetUid);
        await runTransaction(store, async (tx) => {
          const tableRef = doc(store, "tables", tableId.trim());
          const tableSnap = await tx.get(tableRef);
          if (!tableSnap.exists()) throw new Error("That table isn't here.");
          const table = readTable(tableSnap.id, tableSnap.data());
          if (!canHandTableTo(user.uid, table, targetUid, named ? [named] : [])) {
            throw new Error("Only the owner can hand the table to someone who's already here.");
          }
          const nextRef = doc(store, "tables", table.id, "members", targetUid);
          const selfRef = doc(store, "tables", table.id, "members", user.uid);
          const nextSnap = await tx.get(nextRef);
          const selfSnap = await tx.get(selfRef);
          if (!nextSnap.exists() || !selfSnap.exists()) {
            throw new Error("That person isn't at this table.");
          }
          const nextMember = readMember(nextSnap.id, nextSnap.data());
          const selfMember = readMember(selfSnap.id, selfSnap.data());
          if (nextMember.role !== "member" || selfMember.role !== "owner") {
            throw new Error("Only the owner can hand the table to someone who's already here.");
          }
          tx.update(tableRef, tablePayload({ ...table, ownerId: targetUid }));
          tx.update(nextRef, memberPayload({ ...nextMember, role: "owner" }));
          tx.update(selfRef, memberPayload({ ...selfMember, role: "member" }));
          writeActivityInTx(
            tx,
            store,
            table.id,
            buildActivity({
              type: "ownership",
              actorId: user.uid,
              actorName: selfMember.displayName,
              summary: `${selfMember.displayName} made ${nextMember.displayName} the owner.`,
            }),
          );
        });
        const fresh = await readTableFresh(store, tableId.trim());
        if (fresh?.table.joinCode) {
          await syncJoinCodeDoc(store, fresh.table);
        }
        if (fresh) {
          await rememberSeat(store, user.uid, fresh.table.id, fresh.table.name, "member").catch(() => undefined);
        }
      } catch (error) {
        throw friendly(error);
      }
    },
    async leaveTable(tableId) {
      try {
        const user = requireUser();
        const { db: store } = services();
        const opened = await this.openTable(tableId);
        if (opened.table.ownerId === user.uid) {
          throw new Error("Hand the table to someone else before you leave.");
        }
        await writeActivity(
          store,
          opened.table.id,
          buildActivity({
            type: "left",
            actorId: user.uid,
            actorName: opened.me.displayName,
            summary: `${opened.me.displayName} left the table.`,
          }),
        );
        try {
          await deleteDoc(doc(store, "tables", opened.table.id, "presence", user.uid));
        } catch {
          // Presence cleanup is best-effort before the seat is removed.
        }
        await runTransaction(store, async (tx) => {
          const tableRef = doc(store, "tables", tableId.trim());
          const tableSnap = await tx.get(tableRef);
          if (!tableSnap.exists()) throw new Error("That table isn't here.");
          const table = readTable(tableSnap.id, tableSnap.data());
          if (table.ownerId === user.uid) {
            throw new Error("Hand the table to someone else before you leave.");
          }
          const memberRef = doc(store, "tables", table.id, "members", user.uid);
          const memberSnap = await tx.get(memberRef);
          if (!memberSnap.exists()) throw new Error("You're not at this table.");
          tx.delete(memberRef);
          tx.update(tableRef, tableFieldsForCountBump(table, Math.max(1, table.memberCount - 1)));
        });
        const tableSnap = await getDoc(doc(store, "tables", tableId.trim()));
        if (tableSnap.exists()) {
          await syncJoinCodeDoc(store, readTable(tableSnap.id, tableSnap.data()));
        }
        await deleteDoc(doc(store, "users", user.uid, "seats", tableId.trim())).catch(() => undefined);
      } catch (error) {
        throw friendly(error);
      }
    },
    async touchPresence(tableId, displayName) {
      try {
        const user = requireUser();
        const { db: store } = services();
        const id = tableId.trim();
        if (!id) throw new Error("Choose a table id.");
        await setDoc(
          doc(store, "tables", id, "presence", user.uid),
          presencePayload(buildPresence({ uid: user.uid, displayName })),
        );
      } catch (error) {
        throw friendly(error);
      }
    },
    async clearPresence(tableId) {
      try {
        const user = requireUser();
        const { db: store } = services();
        const id = tableId.trim();
        if (!id) throw new Error("Choose a table id.");
        await deleteDoc(doc(store, "tables", id, "presence", user.uid));
      } catch (error) {
        const code = typeof error === "object" && error && "code" in error ? String(error.code) : "";
        if (code === "not-found") return;
        throw friendly(error);
      }
    },
    async updateSeat(tableId, displayName, seatNote, email, noticesMuted, pingMoves) {
      try {
        const user = requireUser();
        const { db: store } = services();
        const opened = await this.openTable(tableId);
        const nextName = cleanDisplayName(displayName);
        await updateDoc(doc(store, "tables", opened.table.id, "members", user.uid), {
          displayName: nextName,
          role: opened.me.role,
          seatNote: cleanSeatNote(seatNote),
          email: cleanEmail(email),
          noticesMuted: noticesMuted === true,
          pingMoves: pingMoves !== false,
          joinedAt: opened.me.joinedAt,
        });
        try {
          await setDoc(
            doc(store, "tables", opened.table.id, "presence", user.uid),
            presencePayload(buildPresence({ uid: user.uid, displayName: nextName })),
          );
        } catch {
          // Keep seat save even if presence refresh fails.
        }
      } catch (error) {
        throw friendly(error);
      }
    },
    async sendChat(tableId, body, attachment) {
      try {
        const user = requireUser();
        const { db: store } = services();
        const opened = await this.openTable(tableId);
        const message = buildChatMessage({
          body,
          authorId: user.uid,
          authorName: opened.me.displayName,
          link: attachment?.link,
          fileId: attachment?.fileId,
          fileName: attachment?.fileName,
          replyTo: attachment?.replyTo,
          replyName: attachment?.replyName,
          replyBody: attachment?.replyBody,
        });
        await setDoc(
          doc(store, "tables", opened.table.id, "messages", message.id),
          chatPayload(message),
        );
        return message;
      } catch (error) {
        throw friendly(error);
      }
    },
    async deleteChat(tableId, messageId) {
      try {
        const user = requireUser();
        const { db: store } = services();
        const opened = await this.openTable(tableId);
        const message = opened.messages.find((item) => item.id === messageId.trim());
        if (!message) throw new Error("That message isn't here.");
        if (message.authorId !== user.uid && opened.me.role !== "owner") {
          throw new Error("Only the author or the owner can remove that message.");
        }
        await deleteDoc(doc(store, "tables", opened.table.id, "messages", message.id));
      } catch (error) {
        throw friendly(error);
      }
    },
    async reactToChat(tableId, messageId, emoji) {
      try {
        const user = requireUser();
        const { db: store } = services();
        const opened = await this.openTable(tableId);
        const message = opened.messages.find((item) => item.id === messageId.trim());
        if (!message) throw new Error("That message isn't here.");
        const reactions = toggleReaction(message.reactions ?? {}, user.uid, emoji);
        await updateDoc(doc(store, "tables", opened.table.id, "messages", message.id), { reactions });
      } catch (error) {
        throw friendly(error);
      }
    },
    async sendNotice(tableId, subject, body) {
      try {
        const user = requireUser();
        const { db: store } = services();
        const opened = await this.openTable(tableId);
        if (!canSendNotice(opened.me.role, opened.me.canNotice)) {
          throw new Error("Only the owner can email this table.");
        }
        const base = noticeWorkerUrl();
        if (!base) {
          throw new Error("Notices aren't set up yet.");
        }
        const token = await user.getIdToken();
        const response = await fetch(`${base}/sendNotice`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            tableId: tableId.trim(),
            subject,
            body,
          }),
        });
        const payload = (await response.json().catch(() => ({}))) as {
          noticeId?: unknown;
          recipientCount?: unknown;
          error?: unknown;
        };
        if (!response.ok) {
          throw new Error(
            typeof payload.error === "string" && payload.error
              ? payload.error
              : "That notice didn't send.",
          );
        }
        if (typeof payload.noticeId !== "string" || typeof payload.recipientCount !== "number") {
          throw new Error("The notice didn't go through.");
        }
        await writeActivity(
          store,
          tableId.trim(),
          buildActivity({
            type: "notice",
            actorId: user.uid,
            actorName: opened.me.displayName,
            summary: `${opened.me.displayName} sent a notice.`,
          }),
        );
        return {
          noticeId: payload.noticeId,
          recipientCount: payload.recipientCount,
        };
      } catch (error) {
        throw friendly(error);
      }
    },
    async uploadFile(tableId, file, visibility, sharedWith) {
      const user = requireUser();
      const { db: store } = services();
      const checked = assertAllowedFile({ name: file.name, type: file.type, size: file.size });
      const docFile = buildFileDoc({
        id: newFileId(),
        name: checked.name,
        ownerId: user.uid,
        contentType: checked.contentType,
        size: checked.size,
        visibility: cleanFileVisibility(visibility),
        sharedWith,
      });
      const tableKey = tableId.trim();
      const fileRef = doc(store, "tables", tableKey, "files", docFile.id);
      const parts = collection(fileRef, "parts");
      await setDoc(fileRef, filePayload(docFile));
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        let index = 0;
        for (let offset = 0; offset < bytes.length; offset += FILE_CHUNK_BYTES) {
          await setDoc(doc(parts, String(index)), {
            index,
            data: bytesToBase64(bytes.subarray(offset, offset + FILE_CHUNK_BYTES)),
          });
          index += 1;
        }
        return docFile;
      } catch (error) {
        try {
          const written = await getDocs(parts);
          await Promise.all(written.docs.map((item) => deleteDoc(item.ref)));
          await deleteDoc(fileRef);
        } catch {
          // Best-effort cleanup if the bytes never finished landing.
        }
        throw friendly(error);
      }
    },
    async updateFileSharing(tableId, fileId, visibility, sharedWith) {
      try {
        const user = requireUser();
        const { db: store } = services();
        const fileRef = doc(store, "tables", tableId.trim(), "files", fileId.trim());
        const snap = await getDoc(fileRef);
        if (!snap.exists()) throw new Error("That file isn't here.");
        const current = readFile(snap.id, snap.data());
        if (current.ownerId !== user.uid) throw new Error("Only the uploader can change sharing.");
        const nextVisibility = cleanFileVisibility(visibility);
        const nextShared =
          nextVisibility === "shared" ? cleanSharedWith(sharedWith, user.uid) : [];
        if (nextVisibility === "shared" && nextShared.length === 0) {
          throw new Error("Pick someone to share with, or choose a different option.");
        }
        await updateDoc(fileRef, {
          name: current.name,
          ownerId: current.ownerId,
          contentType: current.contentType,
          size: current.size,
          visibility: nextVisibility,
          sharedWith: nextShared,
          createdAt: current.createdAt,
        });
      } catch (error) {
        throw friendly(error);
      }
    },
    async deleteFile(tableId, fileId) {
      try {
        const user = requireUser();
        const { db: store } = services();
        const tableKey = tableId.trim();
        const fileKey = fileId.trim();
        const fileRef = doc(store, "tables", tableKey, "files", fileKey);
        const snap = await getDoc(fileRef);
        if (!snap.exists()) throw new Error("That file isn't here.");
        const current = readFile(snap.id, snap.data());
        if (current.ownerId !== user.uid) throw new Error("Only the uploader can delete this file.");
        const parts = await getDocs(collection(fileRef, "parts"));
        await Promise.all(parts.docs.map((item) => deleteDoc(item.ref)));
        await deleteDoc(fileRef);
      } catch (error) {
        throw friendly(error);
      }
    },
    async openFile(tableId, fileId) {
      try {
        requireUser();
        const { db: store } = services();
        const fileRef = doc(store, "tables", tableId.trim(), "files", fileId.trim());
        const snap = await getDoc(fileRef);
        if (!snap.exists()) throw new Error("That file isn't here.");
        const current = readFile(snap.id, snap.data());
        const parts = await getDocs(collection(fileRef, "parts"));
        const ordered = parts.docs
          .map((item) => item.data())
          .filter((data) => typeof data.data === "string" && typeof data.index === "number")
          .sort((a, b) => a.index - b.index);
        if (ordered.length === 0) throw new Error("That file isn't here.");
        const chunks = ordered.map((data) => base64ToBytes(String(data.data)));
        const blob = new Blob(
          chunks.map((chunk) => Uint8Array.from(chunk)),
          { type: current.contentType },
        );
        const objectUrl = URL.createObjectURL(blob);
        window.open(objectUrl, "_blank", "noopener,noreferrer");
        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
      } catch (error) {
        throw friendly(error);
      }
    },
    async listFriends() {
      try {
        const user = requireUser();
        const { db: store } = services();
        const [friendsSnap, incomingSnap, outgoingSnap, inviteSnap] = await Promise.all([
          getDocs(collection(store, "users", user.uid, "friends")),
          getDocs(collection(store, "users", user.uid, "requests")),
          getDocs(collection(store, "users", user.uid, "sent")),
          getDocs(collection(store, "users", user.uid, "invites")),
        ]);
        const readNamed = (id: string, data: Record<string, unknown>, whenKey: "since" | "createdAt") => {
          const when = data[whenKey];
          if (typeof data.name !== "string" || typeof when !== "number") return null;
          return { uid: id, name: data.name, [whenKey]: when };
        };
        return {
          friends: sortFriends(
            friendsSnap.docs.flatMap((item) => {
              const row = readNamed(item.id, item.data(), "since");
              return row && "since" in row && typeof row.since === "number"
                ? [{ uid: row.uid, name: row.name, since: row.since }]
                : [];
            }),
          ),
          incoming: incomingSnap.docs.flatMap((item) => {
            const row = readNamed(item.id, item.data(), "createdAt");
            return row && "createdAt" in row && typeof row.createdAt === "number"
              ? [{ uid: row.uid, name: row.name, createdAt: row.createdAt }]
              : [];
          }),
          outgoing: outgoingSnap.docs.flatMap((item) => {
            const row = readNamed(item.id, item.data(), "createdAt");
            return row && "createdAt" in row && typeof row.createdAt === "number"
              ? [{ uid: row.uid, name: row.name, createdAt: row.createdAt }]
              : [];
          }),
          invites: inviteSnap.docs.flatMap((item) => {
            const data = item.data();
            if (
              typeof data.tableName !== "string" ||
              typeof data.fromUid !== "string" ||
              typeof data.fromName !== "string" ||
              typeof data.createdAt !== "number"
            ) {
              return [];
            }
            return [
              {
                tableId: item.id,
                tableName: data.tableName,
                fromUid: data.fromUid,
                fromName: data.fromName,
                createdAt: data.createdAt,
              },
            ];
          }),
        };
      } catch (error) {
        throw friendly(error);
      }
    },
    async requestFriend(email) {
      try {
        const user = requireUser();
        const { db: store } = services();
        await ensureAccount(store, user);
        const key = friendEmailKey(email);
        if (user.email && friendEmailKey(user.email) === key) throw new Error("That's you.");
        const found = await getDoc(doc(store, "userEmails", key));
        if (!found.exists()) throw new Error("No one has that email yet.");
        const data = found.data();
        const uid = typeof data.uid === "string" ? data.uid : "";
        const name = typeof data.name === "string" ? data.name : "";
        if (!uid || !name) throw new Error("No one has that email yet.");
        if (uid === user.uid) throw new Error("That's you.");
        const [friendSnap, incomingSnap, outgoingSnap] = await Promise.all([
          getDoc(doc(store, "users", user.uid, "friends", uid)),
          getDoc(doc(store, "users", user.uid, "requests", uid)),
          getDoc(doc(store, "users", uid, "requests", user.uid)),
        ]);
        if (friendSnap.exists()) throw new Error("You're already friends.");
        if (incomingSnap.exists()) throw new Error("They already asked you.");
        if (outgoingSnap.exists()) throw new Error("You already asked them.");
        const batch = writeBatch(store);
        const createdAt = Date.now();
        batch.set(doc(store, "users", uid, "requests", user.uid), {
          name: friendName(user.displayName || "Member"),
          createdAt,
        });
        batch.set(doc(store, "users", user.uid, "sent", uid), { name, createdAt });
        await batch.commit();
      } catch (error) {
        throw friendly(error);
      }
    },
    async acceptFriend(uid) {
      try {
        const user = requireUser();
        const { db: store } = services();
        await ensureAccount(store, user);
        const other = cleanUid(uid);
        const requestSnap = await getDoc(doc(store, "users", user.uid, "requests", other));
        if (!requestSnap.exists()) throw new Error("That request isn't here.");
        const requestName = requestSnap.data().name;
        if (typeof requestName !== "string") throw new Error("That request isn't here.");
        const mine = await getDoc(doc(store, "users", user.uid));
        const myName = typeof mine.data()?.name === "string" ? mine.data()?.name : friendName(user.displayName || "Member");
        const since = Date.now();
        const batch = writeBatch(store);
        batch.set(doc(store, "users", user.uid, "friends", other), { name: requestName, since });
        batch.set(doc(store, "users", other, "friends", user.uid), { name: myName, since });
        batch.delete(doc(store, "users", user.uid, "requests", other));
        batch.delete(doc(store, "users", other, "sent", user.uid));
        await batch.commit();
      } catch (error) {
        throw friendly(error);
      }
    },
    async declineFriend(uid) {
      try {
        const user = requireUser();
        const { db: store } = services();
        const other = cleanUid(uid);
        const batch = writeBatch(store);
        batch.delete(doc(store, "users", user.uid, "requests", other));
        batch.delete(doc(store, "users", other, "sent", user.uid));
        await batch.commit();
      } catch (error) {
        throw friendly(error);
      }
    },
    async cancelFriendRequest(uid) {
      try {
        const user = requireUser();
        const { db: store } = services();
        const other = cleanUid(uid);
        const batch = writeBatch(store);
        batch.delete(doc(store, "users", other, "requests", user.uid));
        batch.delete(doc(store, "users", user.uid, "sent", other));
        await batch.commit();
      } catch (error) {
        throw friendly(error);
      }
    },
    async inviteFriend(tableId, friendUid) {
      try {
        const user = requireUser();
        const { db: store } = services();
        const friend = cleanUid(friendUid);
        const opened = await this.openTable(tableId);
        const block = inviteBlock({
          role: opened.me.role,
          canInvite: opened.me.canInvite,
          friends: (await getDoc(doc(store, "users", user.uid, "friends", friend))).exists(),
          seated: opened.members.some((member) => member.uid === friend),
          archived: opened.table.archived,
          full: opened.table.memberCount >= opened.table.seatLimit,
          self: friend === user.uid,
        });
        if (block) throw new Error(block);
        await setDoc(doc(store, "users", friend, "invites", opened.table.id), {
          tableName: opened.table.name,
          fromUid: user.uid,
          fromName: opened.me.displayName,
          createdAt: Date.now(),
        });
      } catch (error) {
        throw friendly(error);
      }
    },
    async declineInvite(tableId) {
      try {
        const user = requireUser();
        const { db: store } = services();
        const id = tableId.trim();
        if (!id) throw new Error("Choose a table id.");
        await deleteDoc(doc(store, "users", user.uid, "invites", id));
      } catch (error) {
        throw friendly(error);
      }
    },
    async setInvitePrivilege(tableId, uid, canInvite) {
      try {
        const user = requireUser();
        const { db: store } = services();
        const target = cleanUid(uid);
        const opened = await this.openTable(tableId);
        if (opened.me.role !== "owner") throw new Error("Only the owner can do that.");
        const member = opened.members.find((item) => item.uid === target);
        if (!member || member.role === "owner") throw new Error("Pick someone else at the table.");
        await updateDoc(doc(store, "tables", opened.table.id, "members", target), {
          ...memberPayload(member),
          canInvite: canInvite === true,
        });
      } catch (error) {
        throw friendly(error);
      }
    },
    async setNoticePrivilege(tableId, uid, canNotice) {
      try {
        const user = requireUser();
        const { db: store } = services();
        const target = cleanUid(uid);
        const opened = await this.openTable(tableId);
        if (opened.me.role !== "owner") throw new Error("Only the owner can do that.");
        const member = opened.members.find((item) => item.uid === target);
        if (!member || member.role === "owner") throw new Error("Pick someone else at the table.");
        await updateDoc(doc(store, "tables", opened.table.id, "members", target), {
          ...memberPayload(member),
          canNotice: canNotice === true,
        });
      } catch (error) {
        throw friendly(error);
      }
    },
    async updateAccount(name, photo) {
      try {
        const user = requireUser();
        const { auth: current, db: store } = services();
        const nextName = cleanDisplayName(name);
        const nextPhoto = cleanPhoto(photo);
        if (photo.trim() && !nextPhoto) throw new Error("Use a smaller picture.");
        if (current.currentUser) await updateProfile(current.currentUser, { displayName: nextName });
        await setDoc(doc(store, "users", user.uid), { name: nextName, photo: nextPhoto }, { merge: true });
        if (user.email) {
          await setDoc(doc(store, "userEmails", friendEmailKey(user.email)), { uid: user.uid, name: nextName });
        }
        const seats = await getDocs(collection(store, "users", user.uid, "seats"));
        await Promise.all(
          seats.docs.map(async (seat) => {
            const memberRef = doc(store, "tables", seat.id, "members", user.uid);
            const snap = await getDoc(memberRef);
            if (!snap.exists()) {
              await deleteDoc(seat.ref).catch(() => undefined);
              return;
            }
            const member = readMember(snap.id, snap.data());
            await updateDoc(memberRef, { ...memberPayload(member), photo: nextPhoto });
            const tableSnap = await getDoc(doc(store, "tables", seat.id));
            if (tableSnap.exists()) {
              const table = readTable(tableSnap.id, tableSnap.data());
              await rememberSeat(store, user.uid, table.id, table.name, member.role);
            }
          }),
        );
      } catch (error) {
        throw friendly(error);
      }
    },
    async changePassword(currentPassword, nextPassword) {
      try {
        const user = requireUser();
        const { auth: current } = services();
        const signedIn = current.currentUser;
        if (!signedIn || !signedIn.email) throw new Error("Sign in again, then try that.");
        if (nextPassword.length < 8) throw new Error("Use at least 8 characters.");
        const credential = EmailAuthProvider.credential(signedIn.email, currentPassword);
        await reauthenticateWithCredential(signedIn, credential);
        await updatePassword(signedIn, nextPassword);
      } catch (error) {
        throw friendly(error);
      }
    },
    async listAccountTables() {
      try {
        const user = requireUser();
        const { db: store } = services();
        const [owned, seats] = await Promise.all([
          this.listOwnedTables(),
          getDocs(collection(store, "users", user.uid, "seats")),
        ]);
        const byId = new Map<string, AccountTable>();
        for (const table of owned) {
          byId.set(table.id, { id: table.id, name: table.name, role: "owner", archived: table.archived });
        }
        for (const seat of seats.docs) {
          if (byId.has(seat.id)) continue;
          const data = seat.data();
          const role = data.role === "owner" ? "owner" : "member";
          const fallback = typeof data.name === "string" ? data.name : "Table";
          try {
            const snap = await getDoc(doc(store, "tables", seat.id));
            if (!snap.exists()) {
              byId.set(seat.id, { id: seat.id, name: fallback, role, archived: false });
              continue;
            }
            const table = readTable(snap.id, snap.data());
            byId.set(table.id, { id: table.id, name: table.name, role: table.ownerId === user.uid ? "owner" : role, archived: table.archived });
          } catch {
            byId.set(seat.id, { id: seat.id, name: fallback, role, archived: false });
          }
        }
        return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
      } catch (error) {
        throw friendly(error);
      }
    },
  };
}
