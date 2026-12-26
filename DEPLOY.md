# Putting the 3R Management site live

**Where it is now:** live at https://3rmanagement-site.vercel.app (Vercel project `3rmanagement-site`,
Supabase project in Singapore, database created and filled). To publish code changes, run
`vercel deploy --prod` in this folder. Still to add in Vercel: `SUPABASE_SERVICE_ROLE_KEY` (photo
uploads) and the Resend values (emails), then redeploy. `NEXT_PUBLIC_ALLOW_INDEXING` is `false` so the
copy stays out of search engines; remove it when the real domain points here.

The site runs on Vercel, with its content and uploads in Supabase and its emails sent by Resend.
Nothing here needs a terminal.

## 1. Supabase

1. Create a new project. The live one is in Singapore (`ap-southeast-1`), and `vercel.json` runs the site beside it.
2. Open **SQL Editor → New query**, paste all of `supabase/setup.sql`, and press **Run**. It creates
   every table, locks them down, and adds the `media` storage bucket. Run it once.
3. Collect these values:
   - **Connect → Transaction pooler** (port 6543): the connection string. Replace the password
     placeholder, writing special characters in encoded form (`@` becomes `%40`).
   - **Settings → API**: the project URL and the `service_role` key.

## 2. Resend

1. Add and verify the domain you will send from (Resend lists the DNS records to add).
2. Create an API key with sending access.

## 3. Vercel

1. **Add New → Project**, and import the GitHub repository. Keep the detected settings.
2. Add these environment variables, then deploy.

| Variable | Value |
| --- | --- |
| `PAYLOAD_SECRET` | A long random string from a password generator. Not the local one. |
| `DATABASE_URI` | The Supabase transaction pooler string |
| `NEXT_PUBLIC_SITE_URL` | The address of the site, e.g. `https://www.3rmanagement.in`. Use the `vercel.app` address until the domain is connected. |
| `NEXT_PUBLIC_SUPABASE_URL` | The Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | The `service_role` key. Keep it secret. |
| `SUPABASE_MEDIA_BUCKET` | `media` |
| `FIRST_ADMIN_EMAIL` | The owner's email, the only one that can create the first user |
| `SMTP_HOST` | `smtp.resend.com` |
| `SMTP_PORT` | `465` |
| `SMTP_USER` | `resend` |
| `SMTP_PASS` | The Resend API key |
| `EMAIL_FROM` | An address on the domain you verified, e.g. `website@3rmanagement.in` |
| `EMAIL_FROM_NAME` | `3R Management` |
| `FORM_NOTIFY_TO` | Where enquiries should arrive |

The first visit fills the empty database with all 15 pages, so it can take a few seconds.

## 4. Straight after the first deploy

1. Open `/admin` and create the first user with the address set in `FIRST_ADMIN_EMAIL`. Any other
   address is refused, and the form disappears once that user exists. Add further users in
   `/admin → Users`. (`npm run create-admin` does the same from a terminal.)
2. Send yourself a test enquiry from the Contact page. It should arrive by email and appear in the
   admin under **Submissions**.

## 5. Your domain

Add the domain in Vercel and follow its DNS instructions. Then set `NEXT_PUBLIC_SITE_URL` to it and
redeploy, so search engines and shared links use the right address. Old addresses ending in `/`
redirect to the new ones by themselves.

## Editing the site

- **Pages:** `/admin → Pages`. Click any text to type, or select a block to change its photo, link or
  icon. The small toolbar on a selected block moves, copies or deletes it. Every save is kept under
  **Versions**, so you can always go back.
- **New pages:** a new page starts with a banner, text with a photo, and a call to action. Under
  **Sections**, click a design to add it below the section you are working on.
- **Logo, menu, dropdown links, header button and footer links:** `/admin → Site Settings`.
- **Search and sharing:** each page's **SEO** tab.
- **Enquiries:** `/admin → Submissions`.
