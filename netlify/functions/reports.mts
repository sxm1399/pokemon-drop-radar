import { getStore } from "@netlify/blobs";
import type { Config, Context } from "@netlify/functions";

// Friend-sourced stock reports, grouped by the first 3 digits of the ZIP so
// nearby ZIPs see each other's reports. One blob per report (append-only).
const STORES = [
  "Walmart", "Target", "Costco", "Sam's Club", "GameStop", "Best Buy",
  "Dollar General", "Five Below", "Barnes & Noble", "Other",
];
const PRODUCTS = ["Delta Reign", "30th Celebration", "UPC", "Other"];
const MAX_AGE_MS = 72 * 60 * 60 * 1000; // show the last 3 days
const ZIP_RE = /^\d{5}$/;

const clean = (v: unknown, max: number) =>
  String(v ?? "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, max);

export default async (req: Request, context: Context) => {
  const store = getStore({ name: "stock-reports", consistency: "strong" });

  if (req.method === "GET") {
    const zip = new URL(req.url).searchParams.get("zip") ?? "";
    if (!ZIP_RE.test(zip)) return Response.json({ error: "Enter a 5-digit ZIP code." }, { status: 400 });
    const area = zip.slice(0, 3);
    const { blobs } = await store.list({ prefix: `${area}/` });
    const now = Date.now();
    // Keys are "<area>/<timestamp>-<random>", so newest sort last.
    const fresh = blobs
      .map((b) => ({ key: b.key, ts: Number(b.key.split("/")[1]?.split("-")[0]) }))
      .filter((b) => Number.isFinite(b.ts) && now - b.ts < MAX_AGE_MS)
      .sort((a, b) => b.ts - a.ts)
      .slice(0, 60);
    const reports = (await Promise.all(fresh.map((b) => store.get(b.key, { type: "json" })))).filter(Boolean);
    // Clean up old reports in the background.
    const stale = blobs.filter((b) => now - Number(b.key.split("/")[1]?.split("-")[0]) >= MAX_AGE_MS);
    if (stale.length) context.waitUntil(Promise.all(stale.slice(0, 50).map((b) => store.delete(b.key))));
    return Response.json({ area, reports }, { headers: { "cache-control": "no-store" } });
  }

  if (req.method === "POST") {
    let body: Record<string, unknown>;
    try { body = await req.json(); } catch { return Response.json({ error: "Bad request." }, { status: 400 }); }
    const zip = clean(body.zip, 5);
    const storeName = clean(body.store, 30);
    const product = clean(body.product, 30);
    const status = body.status === "in" ? "in" : body.status === "out" ? "out" : "";
    const note = clean(body.note, 120);
    if (!ZIP_RE.test(zip)) return Response.json({ error: "Enter a 5-digit ZIP code." }, { status: 400 });
    if (!STORES.includes(storeName)) return Response.json({ error: "Pick a store." }, { status: 400 });
    if (!PRODUCTS.includes(product)) return Response.json({ error: "Pick a product." }, { status: 400 });
    if (!status) return Response.json({ error: "Pick in stock or sold out." }, { status: 400 });
    const ts = Date.now();
    const report = { zip, store: storeName, product, status, note, ts };
    await store.setJSON(`${zip.slice(0, 3)}/${ts}-${Math.random().toString(36).slice(2, 8)}`, report);
    return Response.json({ ok: true, report }, { status: 201 });
  }

  return new Response("Method not allowed", { status: 405 });
};

export const config: Config = {
  path: "/api/reports",
  method: ["GET", "POST"],
  rateLimit: { action: "rate_limit", aggregateBy: ["ip", "domain"], windowSize: 60, windowLimit: 20 },
};
