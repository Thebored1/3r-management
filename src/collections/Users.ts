import { APIError, type Access, type CollectionConfig } from "payload";

// ============================================================
// Editors.
//
// `auth: true` gives login, sessions and password reset. What it
// does not give is any separation between the people using it:
// without the role below, every account could create further
// accounts, so "can edit a page" and "can hand somebody else the
// keys" were the same permission.
//
// Two roles, deliberately. A starter that ships five invents a
// hierarchy nobody asked for; one that ships none makes every
// editor an administrator.
// ============================================================

export type UserRole = "admin" | "editor";

/** True for an authenticated admin. */
const isAdmin: Access = ({ req }) => (req.user as { role?: UserRole } | undefined)?.role === "admin";

/** Admins, or the user acting on their own account. */
const isAdminOrSelf: Access = ({ req }) => {
  const user = req.user as { id?: string | number; role?: UserRole } | undefined;
  if (!user) return false;
  if (user.role === "admin") return true;
  // Narrowed to their own document rather than returning a bare boolean, so
  // this also constrains a list query rather than only a single read.
  return { id: { equals: user.id } };
};

export const Users: CollectionConfig = {
  slug: "users",
  auth: true,
  admin: { useAsTitle: "email", defaultColumns: ["email", "name", "role"] },
  access: {
    // Creating a user is how an account is handed out, so it is the one thing
    // an editor must not be able to do. Payload leaves the endpoint open until
    // the first user exists, which is what makes the initial signup possible.
    create: isAdmin,
    delete: isAdmin,
    read: isAdminOrSelf,
    update: isAdminOrSelf,
    // Both roles use the admin panel — that is where the canvas lives.
    admin: ({ req }) => Boolean(req.user),
  },
  fields: [
    { name: "name", type: "text" },
    {
      name: "role",
      type: "select",
      required: true,
      defaultValue: "editor",
      options: [
        { label: "Administrator — can also add and remove users", value: "admin" },
        { label: "Editor — can create and publish pages", value: "editor" },
      ],
      access: {
        // Without this an editor could grant themselves the admin role by
        // editing their own profile, which the update rule above permits.
        update: ({ req }) => (req.user as { role?: UserRole } | undefined)?.role === "admin",
      },
      admin: {
        description:
          "Administrators can add and remove users. Editors can do everything else, including publishing.",
      },
    },
  ],
  hooks: {
    beforeChange: [
      async ({ operation, data, req }) => {
        if (operation !== "create") return data;

        // The first account has to be an administrator or the site is locked:
        // it is created through the open signup endpoint, before any admin
        // exists to assign the role. Payload closes that endpoint as soon as
        // one user exists, so this runs exactly once.
        const { totalDocs } = await req.payload.count({ collection: "users" });
        if (totalDocs === 0) {
          // On a live site that open endpoint would let any visitor claim the
          // admin before its owner does, so the welcome form accepts only the
          // owner's address (FIRST_ADMIN_EMAIL). `npm run create-admin` works too.
          const owner = process.env.FIRST_ADMIN_EMAIL?.trim().toLowerCase();
          const isOwner = Boolean(owner) && String(data.email ?? "").trim().toLowerCase() === owner;
          if (process.env.NODE_ENV === "production" && req.payloadAPI !== "local" && !isOwner) {
            throw new APIError("Use the site owner's email address to create the first user.", 403, undefined, true);
          }
          return { ...data, role: "admin" };
        }

        return data;
      },
    ],
  },
};
