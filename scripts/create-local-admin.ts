// Creates the first admin on a LOCAL SQLite database, from LOCAL_ADMIN_EMAIL and
// LOCAL_ADMIN_PASSWORD in .env. Refuses any other database.
//   npx payload run scripts/create-local-admin.ts
import { getPayload } from "payload";
import config from "../src/payload.config";

const { LOCAL_ADMIN_EMAIL: email, LOCAL_ADMIN_PASSWORD: password, DATABASE_URI = "" } = process.env;
if (!DATABASE_URI.startsWith("file:")) throw new Error("Only for a local file: database.");
if (!email || !password) throw new Error("Set LOCAL_ADMIN_EMAIL and LOCAL_ADMIN_PASSWORD in .env.");
const payload = await getPayload({ config });
const { totalDocs } = await payload.count({ collection: "users" });
if (totalDocs) console.log("a user already exists, nothing changed");
else {
  await payload.create({ collection: "users", data: { email, password } as never });
  console.log("created the local admin");
}
process.exit(0);
