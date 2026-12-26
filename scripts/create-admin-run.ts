// The part of create-admin.mjs that talks to Payload. Run that instead.
import { getPayload } from "payload";
import config from "../src/payload.config";

const { NEW_ADMIN_EMAIL: email, NEW_ADMIN_PASSWORD: password } = process.env;
if (!email || !password) throw new Error("Run: npm run create-admin");
const payload = await getPayload({ config });
const { totalDocs } = await payload.find({ collection: "users", where: { email: { equals: email } }, limit: 1 });
if (totalDocs) console.log("That email already has an account. Nothing was changed.");
else {
  await payload.create({ collection: "users", data: { email, password, role: "admin" } });
  console.log(`Done. Sign in at /admin as ${email}.`);
}
process.exit(0);
