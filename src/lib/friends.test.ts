import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { friendEmailKey, inviteBlock, mayInvite } from "./friends";

describe("friends", () => {
  it("stores account emails in lowercase", () => {
    assert.equal(friendEmailKey("  Sam@Example.com "), "sam@example.com");
    assert.throws(() => friendEmailKey("not-an-email"), /email/i);
  });

  it("lets the owner invite, and a member only after the owner allows it", () => {
    assert.equal(mayInvite("owner", false), true);
    assert.equal(mayInvite("member", false), false);
    assert.equal(mayInvite("member", true), true);
    assert.equal(mayInvite(null, true), false);
  });

  it("says why an invite cannot go out", () => {
    const open = {
      role: "owner" as const,
      canInvite: false,
      friends: true,
      seated: false,
      archived: false,
      full: false,
      self: false,
    };
    assert.equal(inviteBlock(open), null);
    assert.equal(inviteBlock({ ...open, role: "member" }), "Only the owner can invite.");
    assert.equal(inviteBlock({ ...open, role: "member", canInvite: true }), null);
    assert.equal(inviteBlock({ ...open, friends: false }), "Add them as a friend first.");
    assert.equal(inviteBlock({ ...open, seated: true }), "They're already at this table.");
    assert.equal(inviteBlock({ ...open, full: true }), "This table is full.");
    assert.equal(inviteBlock({ ...open, self: true }), "That's you.");
    assert.equal(
      inviteBlock({ ...open, archived: true }),
      "This table is inactive. Ask the owner to turn it back on.",
    );
  });
});
