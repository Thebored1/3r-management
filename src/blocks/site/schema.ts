import type { BlockSpec, PropSpec } from "../manifest";

// ============================================================
// 3R Management design blocks: props, defaults, descriptions.
//
// Each block draws one piece of the site's design. How a piece looks (type
// size, spacing, colours, every breakpoint) comes from its `styleId`, a class
// in src/site/site.css; what it says is everything else here. Duplicating a
// block keeps its look, so editors build new content by copying a similar one.
// ============================================================

const design: Record<string, PropSpec> = {
  styleId: { kind: "string", default: "", description: "Design style class from site.css. Copy it from a similar block to reuse its look." },
  classes: { kind: "string", default: "", description: "Layout helper classes (width, alignment, per-device visibility)." },
  anchor: { kind: "string", default: "", description: "Optional id, so links can jump here with #id." },
};
const animation: PropSpec = {
  kind: "enum", default: "none", options: ["none", "fadeIn", "fadeInRight"], description: "Entrance animation when scrolled into view.",
};
const icon = (description: string): PropSpec => ({ kind: "string", default: "", description: `${description} A name from src/site/icons.json; empty for none.` });

export const SITE_SCHEMA: Record<string, BlockSpec> = {
  RPage: {
    name: "RPage", displayName: "Page", canvas: true,
    description: "The page root for 3R pages. Put one RBox per section inside it.",
    props: {},
  },
  RBox: {
    name: "RBox", displayName: "Box", canvas: true,
    description: "A layout container: a full-width section, or a row, column or card inside one. Holds any blocks.",
    props: {
      ...design,
      classes: { ...design.classes, default: "e-flex e-con-boxed e-con e-parent" },
      boxed: { kind: "boolean", default: true, description: "Centre the contents at the site's content width." },
      bgImage: { kind: "url", media: "image", default: "", description: "Background photo." },
      bgImageTablet: { kind: "url", media: "image", default: "", description: "Background photo on tablets, when it differs." },
      bgImageMobile: { kind: "url", media: "image", default: "", description: "Background photo on phones, when it differs." },
    },
  },
  RTitle: {
    name: "RTitle", displayName: "Title", description: "A heading.",
    props: {
      ...design, animation,
      html: { kind: "html", default: "New heading", description: "Heading text." },
      tag: { kind: "enum", default: "h2", options: ["h1", "h2", "h3", "h4", "h5", "h6"], description: "Heading level. Use one h1 per page." },
    },
  },
  RText: {
    name: "RText", displayName: "Text block", description: "A paragraph or short label.",
    props: { ...design, html: { kind: "html", default: "<p>New text.</p>", description: "Text." } },
  },
  RIconCard: {
    name: "RIconCard", displayName: "Icon card", description: "An optional icon with a title and a description. Also used for section headings with a label.",
    props: {
      ...design, animation,
      icon: icon("Icon."),
      title: { kind: "html", default: "Card title", description: "Title." },
      titleTag: { kind: "enum", default: "h3", options: ["h2", "h3", "h4", "h5", "h6"], description: "Heading level of the title." },
      description: { kind: "html", default: "Describe it in a sentence.", description: "Description." },
      href: { kind: "url", default: "", description: "Optional link for the icon and title." },
    },
  },
  RPicture: {
    name: "RPicture", displayName: "Picture", description: "An image, optionally linked.",
    props: {
      ...design,
      src: { kind: "url", media: "image", default: "", description: "Image." },
      alt: { kind: "string", default: "", description: "What the image shows, for screen readers and search engines." },
      size: { kind: "enum", default: "large", options: ["large", "full"], description: "Image size." },
      href: { kind: "url", default: "", description: "Optional link." },
    },
  },
  RPictureCard: {
    name: "RPictureCard", displayName: "Picture card", description: "An image with a title and a line of text.",
    props: {
      ...design,
      src: { kind: "url", media: "image", default: "", description: "Image." },
      alt: { kind: "string", default: "", description: "What the image shows." },
      title: { kind: "string", default: "Title", description: "Title." },
      description: { kind: "string", default: "", description: "Text under the title." },
      href: { kind: "url", default: "", description: "Optional link on the image." },
    },
  },
  RButton: {
    name: "RButton", displayName: "Button (3R)", description: "A button link.",
    props: {
      ...design,
      text: { kind: "string", default: "Get in Touch", description: "Button text." },
      href: { kind: "url", default: "/contact-us", description: "Where it goes." },
      newTab: { kind: "boolean", default: false, description: "Open in a new tab." },
      icon: icon("Icon beside the text."),
    },
  },
  RCounter: {
    name: "RCounter", displayName: "Counter", description: "A number that counts up when it scrolls into view.",
    props: {
      ...design,
      title: { kind: "string", default: "Label", description: "Label." },
      value: { kind: "number", default: 100, description: "Final number.", min: 0 },
      prefix: { kind: "string", default: "", description: "Text before the number." },
      suffix: { kind: "string", default: "", description: "Text after the number, e.g. +." },
      duration: { kind: "number", default: 2000, description: "Count-up time in milliseconds.", min: 0, max: 10000 },
    },
  },
  RBullets: {
    name: "RBullets", displayName: "List", description: "A vertical list of lines, each optionally a link.",
    props: {
      ...design,
      icon: icon("Icon before each line."),
      items: {
        kind: "list", default: [{ text: "List item", href: "" }], description: "Lines.",
        itemFields: {
          text: { kind: "string", default: "", description: "Text" },
          href: { kind: "url", default: "", description: "Link (optional)" },
        },
      },
    },
  },
  RFeature: {
    name: "RFeature", displayName: "Feature", description: "A white feature box with a bullet icon, title and text.",
    props: {
      ...design,
      icon: { ...icon("Icon."), default: "circle" },
      title: { kind: "string", default: "Feature", description: "Title." },
      description: { kind: "string", default: "Describe the feature.", description: "Text." },
    },
  },
  RSectionTitle: {
    name: "RSectionTitle", displayName: "Section title", description: "A section title with a divider.",
    props: { ...design, text: { kind: "string", default: "Section title", description: "Title." } },
  },
  RTeam: {
    name: "RTeam", displayName: "Team member", description: "A person's photo, name and role. Clicking opens their biography.",
    props: {
      ...design,
      photo: { kind: "url", media: "image", default: "", description: "Photo." },
      photoAlt: { kind: "string", default: "", description: "What the photo shows." },
      name: { kind: "string", default: "Name", description: "Name." },
      role: { kind: "string", default: "Role", description: "Job title." },
      bio: { kind: "text", default: "", description: "Biography shown in the pop-up." },
    },
  },
  RAccordion: {
    name: "RAccordion", displayName: "Questions", description: "Expandable questions and answers. Also published to search engines as an FAQ.",
    props: {
      ...design,
      items: {
        kind: "list", default: [{ question: "Question?", answer: "Answer.", styleIds: "" }], description: "Questions.",
        itemFields: {
          question: { kind: "string", default: "", description: "Question" },
          answer: { kind: "text", default: "", description: "Answer" },
          styleIds: { kind: "string", default: "", description: "Design classes (leave as is)" },
        },
      },
    },
  },
  RTabs: {
    name: "RTabs", displayName: "Tabs", description: "Side-by-side tabs on desktop, stacked on phones. Each tab holds blocks in its own slot.",
    slots: (p) => (Array.isArray(p.items) ? p.items : []).map((_, i) => `tab-${i}`),
    props: {
      ...design,
      items: {
        kind: "list", default: [{ title: "TAB ONE", subtitle: "", anchor: "", styleId: "" }, { title: "TAB TWO", subtitle: "", anchor: "", styleId: "" }], description: "Tabs.",
        itemFields: {
          title: { kind: "string", default: "", description: "Tab name" },
          subtitle: { kind: "string", default: "", description: "Second line" },
          anchor: { kind: "string", default: "", description: "Link id (optional)" },
          styleId: { kind: "string", default: "", description: "Design class (leave as is)" },
        },
      },
    },
  },
  RRoadmap: {
    name: "RRoadmap", displayName: "Roadmap", description: "A three-step progress line of upcoming work.",
    props: {
      ...design,
      items: {
        kind: "list", default: [{ stage: "active", status: "ACTIVE ROLLOUT", title: "Title", text: "Text." }], description: "Steps.",
        itemFields: {
          stage: { kind: "string", default: "upcoming", description: "Colour: active, development or upcoming" },
          status: { kind: "string", default: "", description: "Badge" },
          title: { kind: "string", default: "", description: "Title" },
          text: { kind: "text", default: "", description: "Text" },
        },
      },
    },
  },
  RJourney: {
    name: "RJourney", displayName: "Journey", description: "A vertical company timeline with photos.",
    props: {
      ...design,
      items: {
        kind: "list", default: [{ image: "", imageAlt: "", year: "2026", label: "LABEL", title: "Title", text: "Text.", tags: "" }], description: "Milestones.",
        itemFields: {
          image: { kind: "url", media: "image", default: "", description: "Photo" },
          imageAlt: { kind: "string", default: "", description: "What the photo shows" },
          year: { kind: "string", default: "", description: "Year" },
          label: { kind: "string", default: "", description: "Label" },
          title: { kind: "string", default: "", description: "Title" },
          text: { kind: "text", default: "", description: "Text" },
          tags: { kind: "string", default: "", description: "Tags, separated by |" },
        },
      },
    },
  },
  RMap: {
    name: "RMap", displayName: "Map", description: "A Google map of an address.",
    props: {
      ...design,
      address: { kind: "string", default: "New Delhi, India", description: "Address." },
      zoom: { kind: "number", default: 12, description: "Zoom level.", min: 1, max: 20 },
    },
  },
  RContactForm: {
    name: "RContactForm", displayName: "Contact form", description: "The enquiry form. Messages are saved under Submissions and emailed to the team.",
    props: {
      ...design,
      heading: { kind: "string", default: "Send us a message", description: "Heading." },
      submitLabel: { kind: "string", default: "Submit Enquiry →", description: "Button text." },
      successMessage: { kind: "string", default: "Thank you for your message. It has been sent.", description: "Shown after sending." },
      fields: {
        kind: "list", description: "Form fields.",
        default: [{ name: "your-email", label: "Email", type: "email", placeholder: "your@email.com", required: true, options: "" }],
        itemFields: {
          name: { kind: "string", default: "field", description: "Field name (no spaces)" },
          label: { kind: "string", default: "", description: "Label" },
          type: { kind: "string", default: "text", description: "text, email, tel, select or textarea" },
          placeholder: { kind: "string", default: "", description: "Hint inside the box" },
          required: { kind: "boolean", default: false, description: "Required" },
          options: { kind: "string", default: "", description: "Choices for a select, separated by |" },
        },
      },
    },
  },
};
