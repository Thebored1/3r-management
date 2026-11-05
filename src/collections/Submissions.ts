import type { Access, CollectionConfig } from "payload";

// ============================================================
// Form submissions.
//
// Every contact/lead form on the site writes here through the
// /api/forms/submit endpoint. The collection is deliberately
// inert: nobody creates or edits a submission by hand, they
// arrive from the endpoint and are read.
//
// Why create is closed
// --------------------
// Payload exposes REST create for every collection. Left open,
// anyone could POST straight to /api/submissions and skip the
// honeypot, the rate limit and the validation the endpoint does.
// So create is denied here and the endpoint writes with
// overrideAccess — the validated path is the only way in.
// ============================================================

type UserRole = "admin" | "editor";
const isAdmin: Access = ({ req }) => (req.user as { role?: UserRole } | undefined)?.role === "admin";

export const Submissions: CollectionConfig = {
  slug: "submissions",
  admin: {
    group: "Forms",
    useAsTitle: "form",
    defaultColumns: ["form", "name", "email", "createdAt"],
    // A submission is a record of something that happened; editing it would
    // rewrite history, so the whole form is read-only in the admin.
    hidden: false,
  },
  access: {
    create: () => false, // only the endpoint, via overrideAccess
    read: ({ req }) => Boolean(req.user),
    update: () => false,
    // Kept for admins alone — clearing out spam or test entries is a real
    // need, but not one every editor should have over customer enquiries.
    delete: isAdmin,
  },
  fields: [
    {
      name: "form",
      type: "text",
      required: true,
      admin: { readOnly: true, description: "Which form this came from." },
    },
    // Lifted out of the data for the list columns, so the table is readable
    // without opening each row. Both are optional — a form need not have them.
    { name: "name", type: "text", admin: { readOnly: true } },
    { name: "email", type: "text", admin: { readOnly: true } },
    {
      name: "page",
      type: "text",
      admin: { readOnly: true, description: "The path the form was submitted from." },
    },
    {
      name: "data",
      type: "json",
      admin: {
        readOnly: true,
        description: "Every field exactly as submitted.",
      },
    },
  ],
};
