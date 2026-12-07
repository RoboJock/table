import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PHOTO_MAX_CHARS, PHOTO_VIEW, cleanPhoto, cropSource, photoOk } from "./profile";

describe("profile photo", () => {
  it("accepts an empty picture or a small jpeg", () => {
    assert.equal(photoOk(""), true);
    assert.equal(photoOk("data:image/jpeg;base64,abcd"), true);
    assert.equal(photoOk("data:image/png;base64,abcd"), false);
    assert.equal(photoOk(`data:image/jpeg;base64,${"a".repeat(PHOTO_MAX_CHARS)}`), false);
    assert.equal(cleanPhoto("nope"), "");
    assert.equal(cleanPhoto("data:image/jpeg;base64,abcd"), "data:image/jpeg;base64,abcd");
  });

  it("keeps the crop square inside the picture", () => {
    const wide = cropSource(800, 400, 1, 10_000, -10_000);
    assert.ok(wide.sx >= -0.01);
    assert.ok(wide.sy >= -0.01);
    assert.ok(wide.sx + wide.sw <= 800.01);
    assert.ok(wide.sy + wide.sh <= 400.01);
    assert.ok(Math.abs(wide.sw - wide.sh) < 0.01);

    const zoomed = cropSource(800, 400, 2, 30, -20);
    assert.ok(zoomed.sw < PHOTO_VIEW);
    assert.ok(zoomed.sx >= -0.01 && zoomed.sy >= -0.01);
    assert.ok(zoomed.sx + zoomed.sw <= 800.01);
    assert.ok(zoomed.sy + zoomed.sh <= 400.01);
  });
});
