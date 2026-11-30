export type MessageSegment =
  | { type: "text"; content: string }
  | { type: "inline-code"; content: string }
  | { type: "code-block"; content: string; language?: string };

const WHITESPACE_ONLY_RE = /^\s+$/u;
const EXTENDED_PICTOGRAPHIC_RE = /\p{Extended_Pictographic}/u;

const graphemeSegmenter =
  typeof Intl !== "undefined" && typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
    : null;

/**
 * Returns true if the message contains only 1–3 emoji graphemes (ignoring whitespace).
 */
export function isEmojiOnlyMessage(content: string): boolean {
  const trimmed = content.trim();
  if (!trimmed) return false;

  const graphemes: string[] = graphemeSegmenter
    ? Array.from(graphemeSegmenter.segment(trimmed), (s) => s.segment)
    : Array.from(trimmed);

  let emojiCount = 0;
  for (const grapheme of graphemes) {
    if (WHITESPACE_ONLY_RE.test(grapheme)) continue;
    if (!EXTENDED_PICTOGRAPHIC_RE.test(grapheme)) {
      return false;
    }
    emojiCount += 1;
    if (emojiCount > 3) return false;
  }

  return emojiCount >= 1 && emojiCount <= 3;
}

function parseInlineCode(text: string): MessageSegment[] {
  if (!text) return [];
  const segments: MessageSegment[] = [];
  const inlineRe = /`([^`\n]+)`/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = inlineRe.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({
        type: "text",
        content: text.slice(lastIndex, match.index),
      });
    }
    segments.push({
      type: "inline-code",
      content: match[1],
    });
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    segments.push({
      type: "text",
      content: text.slice(lastIndex),
    });
  }

  return segments;
}

/**
 * Parses fenced code blocks (```lang\n...\n```) and inline `code` into plain segments.
 * Unclosed fences render as plain text. Never produces HTML.
 */
export function parseMessageContent(content: string): MessageSegment[] {
  if (!content) return [];

  const segments: MessageSegment[] = [];
  let cursor = 0;

  while (cursor < content.length) {
    const openIdx = content.indexOf("```", cursor);
    if (openIdx === -1) {
      segments.push(...parseInlineCode(content.slice(cursor)));
      break;
    }

    // Opening fence must be followed by optional language label and a newline
    const headerEnd = content.indexOf("\n", openIdx + 3);
    if (headerEnd === -1) {
      // Unclosed fence on the last line -> treat remaining text as plain text
      segments.push(...parseInlineCode(content.slice(cursor)));
      break;
    }

    const rawHeader = content.slice(openIdx + 3, headerEnd).replace(/\r$/, "");
    // If the opening line contains another backtick, it's not a valid fenced opener
    if (rawHeader.includes("`")) {
      segments.push(...parseInlineCode(content.slice(cursor, openIdx + 3)));
      cursor = openIdx + 3;
      continue;
    }

    const bodyStart = headerEnd + 1;

    // Find closing ``` at the start of a line
    let searchFrom = bodyStart;
    let closeStart = -1;
    let closeEnd = -1;

    while (searchFrom <= content.length) {
      const nextLineEnd = content.indexOf("\n", searchFrom);
      const lineEnd = nextLineEnd === -1 ? content.length : nextLineEnd;
      const line = content.slice(searchFrom, lineEnd).replace(/\r$/, "");

      if (/^```[ \t]*$/.test(line)) {
        closeStart = searchFrom;
        closeEnd = nextLineEnd === -1 ? content.length : nextLineEnd + 1;
        break;
      }

      if (nextLineEnd === -1) break;
      searchFrom = nextLineEnd + 1;
    }

    if (closeStart === -1) {
      // Unclosed code fence -> render as plain text
      segments.push(...parseInlineCode(content.slice(cursor)));
      break;
    }

    // Emit text before the opening fence (trimming a single trailing newline directly before fence)
    const before = content.slice(cursor, openIdx);
    if (before) {
      segments.push(...parseInlineCode(before));
    }

    const language = rawHeader.trim() || undefined;
    // Strip the single trailing newline immediately preceding the closing fence
    const rawCode = content.slice(bodyStart, closeStart).replace(/\r?\n$/, "");

    segments.push({
      type: "code-block",
      content: rawCode,
      ...(language ? { language } : {}),
    });

    cursor = closeEnd;
  }

  return segments;
}

/**
 * Escapes an unclosed trailing triple-backtick fence so markdown renderers
 * treat it as plain text instead of swallowing the rest of the message.
 */
export function escapeUnclosedCodeFences(content: string): string {
  if (!content.includes("```")) return content;
  const lines = content.split("\n");
  let openLineIdx = -1;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].replace(/\r$/, "");
    if (openLineIdx === -1) {
      if (/^```[^`]*$/.test(line)) {
        openLineIdx = i;
      }
    } else if (/^```[ \t]*$/.test(line)) {
      openLineIdx = -1;
    }
  }

  if (openLineIdx !== -1) {
    lines[openLineIdx] = lines[openLineIdx].replace(/^```/, "\\`\\`\\`");
    return lines.join("\n");
  }
  return content;
}

/**
 * Validates that a link href uses only http, https, or mailto, and extracts
 * a safe destination host label for hover/focus display.
 */
export function getSafeLinkInfo(
  href: string | undefined
): { safeHref: string; hostLabel: string } | null {
  if (!href) return null;
  const trimmed = href.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return {
        safeHref: parsed.toString(),
        hostLabel: parsed.hostname,
      };
    }
    if (parsed.protocol === "mailto:") {
      const target = parsed.pathname.trim();
      return {
        safeHref: parsed.toString(),
        hostLabel: target || "mailto",
      };
    }
    return null;
  } catch {
    return null;
  }
}
