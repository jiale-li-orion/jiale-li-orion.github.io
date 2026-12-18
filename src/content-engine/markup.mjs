import MarkdownIt from "markdown-it";
import { katex } from "@mdit/plugin-katex";
import hljs from "highlight.js/lib/common";
export const md = new MarkdownIt({
  html: false,
  highlight: (str, lang) =>
    hljs.getLanguage(lang) ? hljs.highlight(str, { language: lang }).value : "",
}).use(katex, { throwOnError: false, trust: false });
export const esc = (str) => md.utils.escapeHtml(String(str ?? ""));
