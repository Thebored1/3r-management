import type { SeedPage } from "../index";
import pages from "./pages.json";

// The 3R Management site: page trees converted from the original
// (tools/visual/convert.mjs) plus the Site Settings.

export const SITE_PAGES = pages as unknown as SeedPage[];

const link = (label: string, href: string) => ({ label, href });

export const SITE_GLOBALS = {
  site: {
    name: "3R Management",
    description: "3R designs, builds, and operates end-to-end solid waste management systems across India — from daily collection to scientific landfills.",
    locale: "en-US",
    sameAs: [
      { url: "https://www.facebook.com/3Rmanagement/" },
      { url: "https://www.linkedin.com/company/3rmanagementprivatelimited/" },
      { url: "https://www.instagram.com/3rmanagement.in/" },
    ],
  },
  header: {
    items: [
      link("Core Solutions", "/solutions"), link("Case Studies", "/projects"), link("Digital Platform", "/digital-platform"),
      link("Urban Sanitation", "/urban-sanitation"), link("Company", "/about-us"),
    ],
    cta: { enabled: true, label: "Get In Touch", href: "/contact-us" },
  },
  footer: {
    text: "",
    columns: [
      { title: "Solutions", links: [link("Integrated SWM", "/integrated-waste-management-solutions"), link("Collection & Transport", "/waste-collection-and-transportation-solutions"), link("Bio-CNG / CBG", "/bio-cng-plant-solutions-in-india"), link("Composting & MRFs", "/material-recovery-facility-solutions"), link("Scientific Landfills", "/scientific-landfill-management"), link("Sanitation — Loop", "/solutions"), link("Wastewater", "/waste-collection-and-transportation-solutions")] },
      { title: "Projects", links: [link("Silvassa (2019 – Ongoing)", "/projects#silvassa"), link("Amritsar (2023 – Ongoing)", "/projects#amritsar"), link("Leh, Ladakh (2021)", "/projects#leh"), link("Kargil (2022)", "/projects#kargil"), link("Delhi — NDMC, CPWD", "/projects#delhindmc"), link("President Estate", "/projects#presidentestate")] },
      { title: "Company", links: [link("About 3R", "/about-us"), link("Ecosmartly Platform", "/digital-platform"), link("Contact", "/contact-us")] },
    ] as { title: string; links: { label: string; href: string }[] }[],
  },
};
