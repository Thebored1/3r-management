import type { CollectionConfig } from "payload";

/**
 * Uploaded images. Payload writes the files, generates the
 * resized variants and exposes them through the media library —
 * replacing the hand-rolled /api/upload route.
 */
export const Media: CollectionConfig = {
  slug: "media",
  access: { read: () => true },
  upload: {
    staticDir: "public/uploads",
    mimeTypes: ["image/*"],
    imageSizes: [
      { name: "thumbnail", width: 400 },
      { name: "card", width: 900 },
      { name: "hero", width: 1920 },
    ],
  },
  fields: [
    {
      name: "alt",
      type: "text",
      admin: { description: "Describe the image for screen readers." },
    },
  ],
};
