import { Marked, Renderer } from "marked";
import hljs from "highlight.js";

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const renderer = new Renderer();

renderer.code = ({ text, lang }) => {
  const language = lang && hljs.getLanguage(lang) ? lang : undefined;
  const highlighted = language
    ? hljs.highlight(text, { language }).value
    : hljs.highlightAuto(text).value;
  const langClass = language ? `language-${escapeHtml(language)}` : "";
  return `<pre><code class="hljs ${langClass}">${highlighted}</code></pre>\n`;
};

const marked = new Marked({
  renderer,
  gfm: true,
  breaks: false,
});

export function renderMarkdown(md: string): string {
  if (!md) return "";
  return marked.parse(md) as string;
}
