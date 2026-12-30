import type { SeedPage } from "../index";
import pages from "./pages.json";

// The 3R Management site: page trees converted from the original
// (tools/visual/convert.mjs) plus the Site Settings.

// The original site has no search descriptions; these restate its own copy.
const DESCRIPTIONS: Record<string, string> = {
  "home": "3R designs, builds, and operates end-to-end solid waste management systems across India, from daily collection to scientific landfills.",
  "about-us": "3R Management was founded on the belief that waste management is a sustainability opportunity. Meet the team and follow our journey since 2014.",
  "agricultural-waste-feedstock-supply": "How agricultural residues are collected, stored and prepared as dependable feedstock for renewable-energy and waste-processing projects.",
  "bio-cng-plant-solutions-in-india": "Bio-CNG and compressed biogas plant solutions in India: feedstock planning, anaerobic digestion, gas upgrading, digestate and safety.",
  "contact-us": "Talk to 3R Management about an integrated waste management mandate, an investment or a partnership. Call, email or send us a message.",
  "digital-platform": "Ecosmartly is the unified command and analytics platform behind every 3R project: collection, processing, user fees and sanitation in real time.",
  "integrated-waste-management-solutions": "A coordinated system linking waste segregation, collection, transport, processing, recovery and the responsible handling of residual waste.",
  "material-recovery-facility-solutions": "Material Recovery Facilities that receive and sort paper, cardboard, plastics and metals from suitable waste streams for recycling.",
  "organic-waste-composting-solutions": "Composting systems for food scraps, garden waste and other biodegradable materials, from segregation through processing.",
  "projects": "3R's waste management projects across India: Silvassa, Amritsar, Leh, Kargil, Delhi and the President's Estate.",
  "scientific-landfill-management": "Engineered landfills for residual waste: site selection, liners, leachate and gas management, monitoring and closure.",
  "solutions": "Integrated waste management and standalone solutions: collection, Bio-CNG, material recovery, landfills, feedstock and wastewater.",
  "urban-sanitation": "Smart sanitation for Indian cities: utility pods with real-time monitoring and predictive maintenance, powered by the Loop platform.",
  "waste-collection-and-transportation-solutions": "Dependable waste collection and transportation: planned routes, suitable vehicles and safe movement of waste to the right destination.",
  "wastewater-management-solutions": "Collection, treatment and safe discharge or reuse of wastewater to protect public health and the environment."
};

// The search titles the original carried until 19 December 2026, when it lost
// them and fell back to WordPress defaults (which is what pages.json captured).
// Recovered from its Analytics page report.
const TITLES: Record<string, string> = {
  "home": "3R Management | Integrated Waste Management Company in India",
  "about-us": "About 3R Management | India's Integrated Waste Management Leader",
  "agricultural-waste-feedstock-supply": "Agricultural Waste Feedstock Supply in India | 3R Management",
  "bio-cng-plant-solutions-in-india": "Bio CNG Plant Solutions in India | 3R Management",
  "contact-us": "Contact 3R Management | Get In Touch",
  "digital-platform": "Ecosmartly – Waste Management Digital Platform | 3R",
  "integrated-waste-management-solutions": "Integrated Waste Management Company in India | 3R Management",
  "material-recovery-facility-solutions": "Material Recovery Facility Solutions in India | 3R Management",
  "organic-waste-composting-solutions": "Organic Waste Composting Solutions in India | 3R Management",
  "projects": "Waste Management Case Studies: Amritsar, Silvassa, Leh & Kargil | 3R Management",
  "scientific-landfill-management": "Scientific Landfill Management Solutions in India | 3R Management",
  "solutions": "Waste Management Solutions – Collection to Landfill | 3R",
  "urban-sanitation": "Smart Sanitation Solutions for Cities | 3R Management",
  "waste-collection-and-transportation-solutions": "Waste Collection and Transportation Services in India | 3R Management",
  "wastewater-management-solutions": "Wastewater Management Solutions in India | 3R Management",
};

export const SITE_PAGES = (pages as unknown as SeedPage[]).map((p) => ({ ...p, metaTitle: TITLES[p.slug] ?? p.metaTitle, description: DESCRIPTIONS[p.slug] ?? p.description }));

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
