import type { APIRoute } from "astro";
import { getDocs } from "../lib/docs";

// Every page of the site. @astrojs/sitemap drops the .html ending, so it lists addresses that differ from
// the canonical ones.
export const GET: APIRoute = async ({ site }) => {
  const pages = ["/", "/onboarding/builder.html", ...(await getDocs()).map((doc) => doc.href)];
  const urls = pages.map((page) => `<url><loc>${new URL(page, site).href}</loc></url>`).join("");
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`,
  );
};
