import { readFileSync } from "node:fs";
import { after, before, beforeEach, describe, it } from "node:test";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { collection, doc, getDoc, getDocs, setDoc, updateDoc } from "firebase/firestore";

const tableId = "t1";

const table = {
  name: "Night",
  ownerId: "owner",
  joinCode: "ABCDEF",
  seatLimit: 4,
  joinPolicy: "inviteOnly",
  memberCount: 2,
  archived: false,
  archivedAt: 0,
  createdAt: 10,
  welcome: "",
};

function seat(role: "owner" | "member", name: string) {
  return {
    displayName: name,
    role,
    seatNote: "",
    email: "",
    noticesMuted: false,
    canInvite: false,
    canNotice: false,
    pingMoves: true,
    photo: "",
    joinedAt: 10,
  };
}

const message = {
  body: "hello",
  authorId: "member",
  authorName: "Member",
  createdAt: 20,
  link: "",
  fileId: "",
  fileName: "",
  replyTo: "",
  replyName: "",
  replyBody: "",
  reactions: {},
};

describe("firestore rules", () => {
  let testEnv: RulesTestEnvironment;

  before(async () => {
    testEnv = await initializeTestEnvironment({
      projectId: "demo-round",
      firestore: {
        rules: readFileSync("firestore.rules", "utf8"),
      },
    });
  });

  after(async () => {
    await testEnv.cleanup();
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      await setDoc(doc(db, "tables", tableId), table);
      await setDoc(doc(db, "tables", tableId, "members", "owner"), seat("owner", "Owner"));
      await setDoc(doc(db, "tables", tableId, "members", "member"), seat("member", "Member"));
      await setDoc(doc(db, "tables", tableId, "messages", "m1"), message);
    });
  });

  it("blocks a signed-out read", async () => {
    const db = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(db, "tables", tableId)));
  });

  it("lets a signed-in person open one table, but not the list or the chat", async () => {
    const db = testEnv.authenticatedContext("stranger").firestore();
    await assertSucceeds(getDoc(doc(db, "tables", tableId)));
    await assertFails(getDocs(collection(db, "tables")));
    await assertFails(getDoc(doc(db, "tables", tableId, "messages", "m1")));
    await assertFails(getDoc(doc(db, "tables", tableId, "members", "owner")));
  });

  it("lets a member read the chat and edit only their own seat", async () => {
    const db = testEnv.authenticatedContext("member").firestore();
    await assertSucceeds(getDoc(doc(db, "tables", tableId, "messages", "m1")));
    await assertSucceeds(
      updateDoc(doc(db, "tables", tableId, "members", "member"), {
        ...seat("member", "Member"),
        seatNote: "By the window",
      }),
    );
    await assertFails(
      updateDoc(doc(db, "tables", tableId, "members", "owner"), {
        ...seat("owner", "Owner"),
        seatNote: "Taken",
      }),
    );
  });

  it("lets only the owner change the welcome", async () => {
    const member = testEnv.authenticatedContext("member").firestore();
    await assertFails(updateDoc(doc(member, "tables", tableId), { ...table, welcome: "Hi" }));
    const owner = testEnv.authenticatedContext("owner").firestore();
    await assertSucceeds(updateDoc(doc(owner, "tables", tableId), { ...table, welcome: "Hi" }));
  });

  it("lets a member send a message and react only as themselves", async () => {
    const db = testEnv.authenticatedContext("member").firestore();
    await assertSucceeds(
      setDoc(doc(db, "tables", tableId, "messages", "m2"), {
        ...message,
        createdAt: 21,
      }),
    );
    await assertSucceeds(
      updateDoc(doc(db, "tables", tableId, "messages", "m1"), {
        reactions: { member: "👍" },
      }),
    );
    const owner = testEnv.authenticatedContext("owner").firestore();
    await assertFails(
      updateDoc(doc(owner, "tables", tableId, "messages", "m1"), {
        reactions: { member: "😄" },
      }),
    );
  });

  it("blocks a stranger from posting", async () => {
    const db = testEnv.authenticatedContext("stranger").firestore();
    await assertFails(
      setDoc(doc(db, "tables", tableId, "messages", "m3"), {
        ...message,
        authorId: "stranger",
        authorName: "Stranger",
      }),
    );
  });
});
