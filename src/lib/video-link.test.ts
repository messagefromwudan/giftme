import { describe, expect, it } from "vitest";
import { embedUrl, isValidVideoRef, parseVideoLink, VIDEO_FRAME_ORIGINS } from "./video-link";

const yt = (id: string) => ({ provider: "youtube", id });

describe("parseVideoLink", () => {
  it("accepts the YouTube forms", () => {
    expect(parseVideoLink("https://youtu.be/r-z8tLRyYfI")).toEqual(yt("r-z8tLRyYfI"));
    expect(parseVideoLink("  https://youtu.be/r-z8tLRyYfI?si=abc123&t=5  ")).toEqual(yt("r-z8tLRyYfI"));
    expect(parseVideoLink("https://www.youtube.com/watch?v=r-z8tLRyYfI&list=PL1")).toEqual(yt("r-z8tLRyYfI"));
    expect(parseVideoLink("https://m.youtube.com/watch?v=r-z8tLRyYfI")).toEqual(yt("r-z8tLRyYfI"));
    expect(parseVideoLink("https://youtube.com/embed/r-z8tLRyYfI")).toEqual(yt("r-z8tLRyYfI"));
    expect(parseVideoLink("https://www.youtube.com/shorts/r-z8tLRyYfI")).toEqual(yt("r-z8tLRyYfI"));
    expect(parseVideoLink("https://www.youtube.com/live/r-z8tLRyYfI/")).toEqual(yt("r-z8tLRyYfI"));
  });

  it("accepts the Vimeo forms, with the privacy hash of unlisted videos", () => {
    expect(parseVideoLink("https://vimeo.com/123456789")).toEqual({ provider: "vimeo", id: "123456789" });
    expect(parseVideoLink("https://vimeo.com/123456789/a1b2c3d4e5")).toEqual({ provider: "vimeo", id: "123456789", hash: "a1b2c3d4e5" });
    expect(parseVideoLink("https://vimeo.com/123456789?h=a1b2c3d4e5")).toEqual({ provider: "vimeo", id: "123456789", hash: "a1b2c3d4e5" });
    expect(parseVideoLink("https://player.vimeo.com/video/123456789?h=a1b2c3d4e5")).toEqual({ provider: "vimeo", id: "123456789", hash: "a1b2c3d4e5" });
  });

  it("rejects anything that is not exactly a YouTube or Vimeo video", () => {
    const bad = [
      "",
      "youtu.be/r-z8tLRyYfI", // no scheme
      "http://youtu.be/r-z8tLRyYfI", // not https
      "javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "//youtu.be/r-z8tLRyYfI",
      "https://evil.com/watch?v=r-z8tLRyYfI",
      "https://youtube.com.evil.com/watch?v=r-z8tLRyYfI", // look-alike
      "https://evil.com/youtu.be/r-z8tLRyYfI",
      "https://notyoutube.com/watch?v=r-z8tLRyYfI",
      "https://youtu.be.evil.com/r-z8tLRyYfI",
      "https://user:pass@youtu.be/r-z8tLRyYfI", // credentials
      "https://youtu.be@evil.com/r-z8tLRyYfI",
      "https://youtu.be:8443/r-z8tLRyYfI", // port
      "https://youtu.be/",
      "https://youtu.be/short", // bad id length
      "https://youtu.be/r-z8tLRyYfI/extra",
      "https://youtu.be/r-z8tLRyYf!", // bad character
      'https://youtu.be/r-z8tLRyYfI"onload="x',
      "https://www.youtube.com/watch", // no v
      "https://www.youtube.com/watch?v=",
      "https://www.youtube.com/playlist?list=PL12345678901",
      "https://www.youtube.com/channel/UC1234567890123456789012",
      "https://www.youtube.com/embed/r-z8tLRyYfI/more",
      "https://vimeo.com/channels/staffpicks/123456789",
      "https://vimeo.com/abc",
      "https://vimeo.com/123", // too short
      "https://vimeo.com/123456789/zzzzzzzzzz", // hash not hex
      "https://player.vimeo.com/video/123456789?h=nothex!!",
      "https://player.vimeo.com/123456789",
      "https://youtu.be/r-z8tLRyYfI https://evil.com", // whitespace
      "https://youtu.be/r-z8tLRyYfI\nhttps://evil.com",
      `https://youtu.be/${"a".repeat(400)}`,
    ];
    for (const b of bad) expect(parseVideoLink(b), b).toBeNull();
  });
});

describe("embedUrl", () => {
  it("uses youtube-nocookie.com and the Vimeo player with do-not-track, built only from validated parts", () => {
    expect(embedUrl({ provider: "youtube", id: "r-z8tLRyYfI" })).toBe("https://www.youtube-nocookie.com/embed/r-z8tLRyYfI?rel=0&playsinline=1");
    expect(embedUrl({ provider: "vimeo", id: "123456789", hash: "a1b2c3d4e5" })).toBe("https://player.vimeo.com/video/123456789?h=a1b2c3d4e5&dnt=1");
    expect(embedUrl({ provider: "vimeo", id: "123456789" })).toBe("https://player.vimeo.com/video/123456789?dnt=1");
  });

  it("every embed address starts with an origin the Content-Security-Policy allows", () => {
    const urls = [embedUrl({ provider: "youtube", id: "r-z8tLRyYfI" }), embedUrl({ provider: "vimeo", id: "123456789" })];
    for (const u of urls) expect(VIDEO_FRAME_ORIGINS.some((o) => u.startsWith(`${o}/`))).toBe(true);
  });

  it("rejects stored parts that do not validate", () => {
    expect(isValidVideoRef({ provider: "youtube", id: "r-z8tLRyYfI" })).toBe(true);
    expect(isValidVideoRef({ provider: "youtube", id: '"><script>' })).toBe(false);
    expect(isValidVideoRef({ provider: "vimeo", id: "123456789", hash: "xx" })).toBe(false);
    expect(isValidVideoRef({ provider: "other", id: "123456789" })).toBe(false);
    expect(isValidVideoRef({})).toBe(false);
  });
});
