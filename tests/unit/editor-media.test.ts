import { describe, it, expect } from "vitest";
import { BLOCK_SCHEMA, type PropSpec } from "@/blocks/manifest";
import siteMedia from "@/editor/site-media.json";
import { listSiteMedia } from "../../scripts/list-site-media.mjs";

// Editors pick images from the media library or upload them; they never type
// a path. These keep that true as blocks and files are added.

// Prop names that hold an image or video file (not its alt text or position).
const MEDIA_KEY = /^(src|image|images|bgImage|poster|posterSrc|video|videoSrc|logo|avatar|photo|feature)$/;

describe("editor media fields", () => {
  it("the library's list of site files matches public/ (re-run scripts/list-site-media.mjs)", () => {
    expect(siteMedia).toEqual(listSiteMedia());
  });

  it("every image/video prop is edited with the media picker", () => {
    const missing: string[] = [];
    for (const [type, spec] of Object.entries(BLOCK_SCHEMA)) {
      for (const [key, p] of Object.entries(spec.props) as [string, PropSpec][]) {
        if (MEDIA_KEY.test(key) && p.kind !== "list" && !p.media) missing.push(`${type}.${key}`);
        for (const [f, s] of Object.entries(p.itemFields ?? {})) {
          if (MEDIA_KEY.test(f) && !s.media) missing.push(`${type}.${key}[].${f}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });
});
