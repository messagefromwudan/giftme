import { beforeEach, describe, expect, it } from "vitest";
import { MemoryDb, setDb } from "./db";
import { createOrder, deliveryDateBounds } from "./orders";
import { checkCode } from "./codes";
import {
  deleteExpiredMessages,
  deleteUnrevealedMessages,
  messageForRecipient,
  orderForMessages,
  revealPassCode,
  commitMediaUpload,
  currentMessage,
  saveTextMessage,
  setVideoLinkMessage,
  startMediaUpload,
} from "./messages";
import { db } from "./db";

const order = (source: "web" | "agent_api" = "web") =>
  createOrder(
    {
      lang: "ro",
      items: [{ boxId: "GM-01", quantity: 1 }],
      buyer: { name: "Ana Popescu", email: "ana@example.com", phone: "068000000" },
      recipient: { name: "Ion" },
      personalization: { occasion: "Zi de naștere" },
      delivery: { zone: "chisinau", address: "str. Exemplu 1", date: deliveryDateBounds().min },
      payment: "cash",
      acceptTerms: true,
    },
    { source },
  ).then((r) => r.order);

beforeEach(() => setDb(new MemoryDb()));

describe("QR messages", () => {
  it("only the buyer's tracking token can add a message, and only to a confirmed order", async () => {
    const o = await order();
    await expect(orderForMessages(o.id, "wrong")).rejects.toMatchObject({ code: "NOT_FOUND" });
    const pending = await order("agent_api");
    await expect(orderForMessages(pending.id, pending.token)).rejects.toMatchObject({ code: "NOT_CONFIRMED" });
    expect((await orderForMessages(o.id, o.token)).id).toBe(o.id);
  });

  it("text message: long unguessable id, recipient view, one PASS-IT-ON code, deleted 30 days after reveal", async () => {
    const o = await order();
    const m = await saveTextMessage(o, "La mulți ani, Ion!\u0007");
    expect(m.id.length).toBeGreaterThanOrEqual(32);
    const view = await messageForRecipient(m.id);
    expect(view).toMatchObject({ kind: "text", text: "La mulți ani, Ion!", recipient: "Ion", passCode: null });

    const a = await revealPassCode(m.id);
    const b = await revealPassCode(m.id);
    expect(a.code).toMatch(/^PASS-/);
    expect(b.code).toBe(a.code); // revealing twice gives the same single code
    expect((await checkCode(a.code, "friend@example.com")).ok).toBe(true);

    expect(await deleteExpiredMessages(new Date(Date.now() + 29 * 86_400_000))).toBe(0);
    expect(await deleteExpiredMessages(new Date(Date.now() + 31 * 86_400_000))).toBe(1);
    expect(await messageForRecipient(m.id)).toBeNull();
  });

  it("a message whose code is never revealed is deleted only from 27 June 2027 (Chișinău time)", async () => {
    const m = await saveTextMessage(await order(), "Pentru tine");
    // The 30-day step never touches unrevealed messages, however late it runs.
    expect(await deleteExpiredMessages(new Date("2030-01-01T00:00:00Z"))).toBe(0);
    expect(await deleteUnrevealedMessages(new Date())).toBe(0);
    expect(await deleteUnrevealedMessages(new Date("2027-06-26T20:59:59Z"))).toBe(0); // 23:59:59 on 26 June
    expect(await messageForRecipient(m.id)).not.toBeNull();
    expect(await deleteUnrevealedMessages(new Date("2027-06-26T21:00:00Z"))).toBe(1); // 00:00 on 27 June
    expect(await messageForRecipient(m.id)).toBeNull();
  });

  it("a new message replaces the old one", async () => {
    const o = await order();
    const first = await saveTextMessage(o, "prima");
    await saveTextMessage(o, "a doua");
    expect(await messageForRecipient(first.id)).toBeNull();
  });

  it("rejects bad ids, non-media files and oversized uploads", async () => {
    expect(await messageForRecipient("short")).toBeNull();
    const o = await order();
    await expect(startMediaUpload(o, "application/pdf", 1000)).rejects.toMatchObject({ code: "UNSUPPORTED_TYPE" });
    await expect(startMediaUpload(o, "video/mp4", 60 * 1024 * 1024)).rejects.toMatchObject({ code: "TOO_LARGE" });
    await expect(saveTextMessage(o, " ")).rejects.toMatchObject({ code: "INVALID_TEXT" });
  });
});

describe("QR messages with a video link (admin only)", () => {
  const LINK = "https://youtu.be/r-z8tLRyYfI";

  it("the recipient page gets an embed address on youtube-nocookie.com, same id and page as any message", async () => {
    const o = await order();
    const m = await setVideoLinkMessage(o, LINK);
    expect(m.id.length).toBeGreaterThanOrEqual(32);
    expect(await messageForRecipient(m.id)).toMatchObject({
      kind: "video_link",
      embedUrl: "https://www.youtube-nocookie.com/embed/r-z8tLRyYfI?rel=0&playsinline=1",
      mediaUrl: null,
      recipient: "Ion",
      passCode: null,
    });
    expect((await currentMessage(o.id))?.id).toBe(m.id);
  });

  it("an existing message is converted in place: same id (same QR), file removed, reveal state kept", async () => {
    const o = await order();
    const text = await saveTextMessage(o, "mesaj text");
    const { code } = await revealPassCode(text.id);
    const m = await setVideoLinkMessage(o, LINK);
    expect(m.id).toBe(text.id);
    const view = await messageForRecipient(text.id);
    expect(view).toMatchObject({ kind: "video_link", text: null, passCode: { code } });
    expect((await db().messagesForOrder(o.id)).length).toBe(1);
  });

  it("replaces an uploaded video without leaving its file or a second message behind", async () => {
    const o = await order();
    const path = `${o.id}/upload.mp4`;
    await db().insertMessage({
      id: "u".repeat(32),
      orderId: o.id,
      kind: "video",
      mimeType: "video/mp4",
      sizeBytes: 1000,
      storagePath: path,
      createdAt: new Date().toISOString(),
    });
    const removed: string[] = [];
    db().media.remove = async (paths: string[]) => void removed.push(...paths);
    const m = await setVideoLinkMessage(o, LINK);
    expect(m.id).toBe("u".repeat(32)); // same message, same QR
    expect(removed).toEqual([path]);
    const all = await db().messagesForOrder(o.id);
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ kind: "video_link", videoProvider: "youtube", videoId: "r-z8tLRyYfI" });
    expect(all[0].storagePath).toBeUndefined();
  });

  it("rejects links that are not YouTube or Vimeo, and cancelled orders", async () => {
    const o = await order();
    for (const bad of ["https://evil.com/x", "http://youtu.be/r-z8tLRyYfI", "javascript:alert(1)", ""]) {
      await expect(setVideoLinkMessage(o, bad)).rejects.toMatchObject({ code: "INVALID_VIDEO_LINK" });
    }
    expect(await currentMessage(o.id)).toBeNull();
    await expect(setVideoLinkMessage({ ...o, status: "cancelled" }, LINK)).rejects.toMatchObject({ code: "CANCELLED" });
  });

  it("a buyer cannot turn a link message into an upload", async () => {
    const o = await order();
    const m = await setVideoLinkMessage(o, LINK);
    await expect(commitMediaUpload(o, m.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("same deletion rules as every message: 30 days after reveal; never-revealed only from 27 June 2027", async () => {
    const revealed = await setVideoLinkMessage(await order(), LINK);
    await revealPassCode(revealed.id);
    const neverRevealed = await setVideoLinkMessage(await order(), "https://vimeo.com/123456789/a1b2c3d4e5");

    expect(await deleteExpiredMessages(new Date(Date.now() + 29 * 86_400_000))).toBe(0);
    expect(await deleteExpiredMessages(new Date(Date.now() + 31 * 86_400_000))).toBe(1);
    expect(await messageForRecipient(revealed.id)).toBeNull();

    expect(await deleteUnrevealedMessages(new Date("2027-06-26T20:59:59Z"))).toBe(0);
    expect(await messageForRecipient(neverRevealed.id)).toMatchObject({ embedUrl: "https://player.vimeo.com/video/123456789?h=a1b2c3d4e5&dnt=1" });
    expect(await deleteUnrevealedMessages(new Date("2027-06-26T21:00:00Z"))).toBe(1);
    expect(await messageForRecipient(neverRevealed.id)).toBeNull();
  });
});
