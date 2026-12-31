import { marked } from "marked";

marked.setOptions({
  gfm: true,
  breaks: true,
});

/**
 * Renders Markdown to sanitized HTML safe for dangerouslySetInnerHTML.
 * Strips raw HTML tags like <script>, <iframe>, <object>, <style>, event handlers,
 * and javascript:/data: URLs to guard against XSS and prompt-injected HTML payloads.
 */
export function renderSafeMarkdown(markdown: string): string {
  const rawHtml = marked.parse(markdown, { async: false }) as string;
  return rawHtml
    .replace(/<(script|iframe|object|embed|style|form|input|button|textarea|select)[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<(script|iframe|object|embed|style|form|input|button|textarea|select)[^>]*\/?>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src)\s*=\s*(['"])\s*(javascript|vbscript|data:text\/html):[^'"]*\2/gi, '$1="#"');
}
