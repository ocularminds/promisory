import { describe, expect, it } from "vitest";
import { commitmentReference } from "@promisory/domain";

describe("commitment display reference", () => {
  it("keeps short IDs and derives a stable short reference for generated IDs", () => {
    expect(commitmentReference("PM-101")).toBe("PM-101");
    const id = "PM-3f9a2c71-0b4e-4d1a-9c55-2b7e8f0a6d13";
    expect(commitmentReference(id)).toBe("PM-3F9A2C");
    expect(commitmentReference(id)).toBe(commitmentReference(id));
  });
});
