// Creates a page containing an FAQ block, the way an agent would: a plain
// tree posted at the collection, compiled server-side.
//
// Exists to prove the whole chain end to end - block registered, compiled,
// rendered, and lifted back out into FAQPage structured data. Safe to re-run.
//
//   npx payload run scripts/seed-faq-check.ts

import { getPayload } from "payload";
import config from "../src/payload.config";

const payload = await getPayload({ config });

const layout = {
  type: "Section",
  children: [
    { type: "Heading", props: { text: "Questions", level: 1 } },
    {
      type: "Faq",
      props: {
        heading: "Frequently asked questions",
        items: [
          {
            question: "How long does a project take?",
            answer: "Most run six to ten weeks from brief to handover, depending on scope.",
          },
          {
            question: "Do you work to a fixed budget?",
            answer: "Yes. We agree a budget up front and design to it.",
          },
          {
            // Deliberately carries an apostrophe and an ampersand. The
            // renderer escapes both, the JSON-LD keeps them raw, and the
            // audit's cross-check compared the two without decoding — so
            // every question shaped like this one failed a passing build.
            // A fixture without punctuation is why that went unnoticed.
            question: "What's included in design & build?",
            answer: "Drawings, specification and site visits — the full scope is set out in the brief.",
          },
        ],
      },
    },
  ],
};

const { docs } = await payload.find({
  collection: "pages",
  where: { slug: { equals: "faqs" } },
  limit: 1,
  depth: 0,
});

const data = {
  title: "FAQs",
  slug: "faqs",
  _status: "published",
  layout,
  meta: { description: "Answers to the questions we are asked most often." },
} as never;

const res = docs[0]
  ? await payload.update({ collection: "pages", id: docs[0].id, data })
  : await payload.create({ collection: "pages", data });

console.log(`${docs[0] ? "updated" : "created"} faqs — ${Object.keys(res.layout ?? {}).length} nodes`);
process.exit(0);
