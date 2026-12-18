import { items, site } from "../content-engine/content.mjs";
export const GET = ({ site: url }) => {
  const esc = (s) =>
    String(s || "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;");
  return new Response(
    '<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>' +
      esc(site.brand) +
      "</title><description>Writing by " +
      esc(site.name) +
      "</description><link>" +
      url +
      "</link>" +
      items
        .filter((x) => x.section === "writing")
        .map(
          (x) =>
            "<item><title>" +
            esc(x.title) +
            "</title><description>" +
            esc(x.summary) +
            "</description><guid>" +
            url +
            x.path +
            "/</guid><link>" +
            url +
            x.path +
            "/</link><pubDate>" +
            new Date(x.date).toUTCString() +
            "</pubDate></item>",
        )
        .join("") +
      "</channel></rss>",
    { headers: { "Content-Type": "application/rss+xml" } },
  );
};
