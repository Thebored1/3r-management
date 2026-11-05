import config from "@payload-config";
import { GRAPHQL_PLAYGROUND_GET } from "@payloadcms/next/routes";

/**
 * The interactive GraphQL IDE, development only.
 *
 * It is a convenience for exploring the schema locally, not something a
 * deployed site should expose: it advertises the whole API surface and invites
 * probing. Access control still applies to any query run through it, so this is
 * about reducing attack surface rather than closing a data leak.
 *
 * `/api/graphql` itself is unaffected — only the IDE is withheld.
 */
const playground = GRAPHQL_PLAYGROUND_GET(config);

export const GET =
  process.env.NODE_ENV === "production"
    ? () => new Response("Not found", { status: 404 })
    : playground;
