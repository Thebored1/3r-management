import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect, permanentRedirect } from "next/navigation";
import { getSiteSettings, getPublishedPage, getDraftPage, listPageSlugs, getRedirect } from "@/lib/payload";
import { pagePath } from "@/lib/site-url";
import { buildMetadata } from "@/lib/metadata";
import { SITE_INDEXABLE } from "@/lib/indexable";
import { buildGraph, faqsFromNodes } from "@/lib/structured-data";
import { headers, draftMode } from "next/headers";
import { RenderTree } from "@/render/RenderTree";
import { Breadcrumbs } from "@/components/Breadcrumbs";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug?: string[] }> };

function slugOf(parts?: string[]): string {
  return parts?.length ? parts.join("/") : "home";
}

/** The published page, or — inside an authenticated preview — the latest draft. */
async function getViewPage(slug: string) {
  const { isEnabled } = await draftMode();
  return isEnabled ? getDraftPage(slug) : getPublishedPage(slug);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const page = await getViewPage(slugOf(slug));
  const globals = await getSiteSettings();
  // A missing page must not be indexed: without this it would inherit the
  // site defaults and advertise a 404 as a real page.
  if (!page) return { title: "Not found", robots: { index: false, follow: false } };

  return buildMetadata(page, {
    name: globals.site.name,
    description: globals.site.description,
    defaultImage: globals.site.defaultImage,
    locale: globals.site.locale,
    twitterHandle: globals.site.twitterHandle,
    // A preview or staging deploy forces every page noindex — see
    // lib/indexable.ts. Resolved from the environment, not the CMS, because
    // robots.txt has to reach the same decision without a request context.
    indexable: SITE_INDEXABLE,
    alternateLocales: globals.site.alternateLocales,
  });
}

export default async function SitePage({ params }: Props) {
  const { slug } = await params;
  const wanted = slugOf(slug);
  const { isEnabled: isPreview } = await draftMode();
  const page = isPreview ? await getDraftPage(wanted) : await getPublishedPage(wanted);

  if (!page) {
    // No page here — honour an editor-managed redirect before giving up. A
    // real page always wins (this only runs when there was none), so a
    // redirect can never shadow live content. permanentRedirect = 308, plain
    // redirect = 307; both throw, ending the request here.
    const target = await getRedirect(pagePath(wanted));
    if (target?.to) {
      if (target.permanent) permanentRedirect(target.to);
      redirect(target.to);
    }

    // A brand-new install has no pages at all — point the way in.
    const all = await listPageSlugs();
    if (all.length === 0 && wanted === "home") {
      return (
        <div className="grid min-h-[70vh] place-items-center px-6 text-center">
          <div className="max-w-md">
            <h1 className="text-2xl font-semibold tracking-tight">No pages yet</h1>
            <p className="mt-2 text-[15px] leading-relaxed text-neutral-500">
              Create your first page in the admin, or have an agent do it with{" "}
              <code className="rounded bg-neutral-100 px-1.5 py-0.5 text-[13px]">POST /api/pages</code>.
            </p>
            <Link
              href="/admin"
              className="mt-6 inline-block rounded-full bg-neutral-900 px-6 py-3 text-[14px] font-semibold text-white hover:bg-neutral-800"
            >
              Open admin
            </Link>
          </div>
        </div>
      );
    }
    notFound();
  }

  const [globals, knownSlugs, nonce] = await Promise.all([
    getSiteSettings(),
    listPageSlugs(),
    headers().then((h) => h.get("x-nonce") ?? undefined),
  ]);

  const graph = buildGraph({
    globals,
    slug: page.slug,
    pageTitle: page.title,
    knownSlugs,
    // Lifted from the FAQ blocks on this page, so the questions given to
    // search engines are the ones a visitor actually sees.
    faqs: faqsFromNodes(page.content),
    schemaType: page.meta.schemaType,
    // Matches the lang attribute the document is served with, so the graph
    // and the markup cannot disagree about what language this is in.
    language: globals.site.locale,
    page: {
      description: page.meta.description || globals.site.description,
      image: page.meta.image || globals.site.defaultImage,
      updatedAt: page.updatedAt,
      createdAt: page.createdAt,
    },
    // Advanced escape hatch: any schema.org node the structured fields do not
    // cover, merged in on top of the site-wide custom nodes.
    customSchema: page.meta.customSchema,
  });

  return (
    <>
      {/*
        The CSP is nonce-based, and script-src applies to every <script>
        element regardless of type — an unsigned ld+json block is dropped
        before a crawler ever parses it.
      */}
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: JSON.stringify(graph) }}
      />
      {isPreview && (
        <div className="fixed inset-x-0 top-0 z-[60] flex items-center justify-center gap-3 bg-amber-500 px-4 py-1.5 text-[13px] font-medium text-black">
          Draft preview
          <Link href={`/exit-preview?path=${encodeURIComponent(pagePath(wanted))}`} className="underline underline-offset-2">
            Exit
          </Link>
        </div>
      )}
      {/*
        Visible breadcrumb trail — crawlable ancestor links, driven by the same
        breadcrumbTrail() as the BreadcrumbList JSON-LD above. Renders nothing on
        the home page. Move or remove this one line to change placement.
      */}
      <Breadcrumbs slug={page.slug} pageTitle={page.title} knownSlugs={knownSlugs} />
      <RenderTree data={page.content} />
      {/*
        Payload's own edit screen, where the canvas is mounted as the layout
        field — there is no separate /editor route, and linking to one put a
        404 on every published page. nofollow because a crawler following it
        gets a login screen.
      */}
      <Link
        href={`/admin/collections/pages/${page.id}`}
        rel="nofollow"
        className="fixed bottom-5 right-5 z-50 rounded-full bg-neutral-900/90 px-4 py-2.5 text-[13px] font-semibold text-white shadow-lg backdrop-blur hover:bg-neutral-900"
      >
        Edit page
      </Link>
    </>
  );
}
