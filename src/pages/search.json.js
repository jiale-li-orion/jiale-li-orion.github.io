import { render } from "../content-engine/compose.mjs";
import { items } from "../content-engine/content.mjs";
function plain(html) {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
export const GET = () =>
  new Response(
    JSON.stringify(
      items.map((item) => {
        const { title, titleZh, path, tag, tagZh } = item;
        return {
          date: item.date,
          summary: item.summary,
          summaryZh: item.summaryZh,
          title,
          titleZh,
          path,
          tag,
          tagZh,
          body: [
            ...new Set([plain(render(item, false)), plain(render(item, true))]),
          ].join(" "),
        };
      }),
    ),
    { headers: { "Content-Type": "application/json" } },
  );
