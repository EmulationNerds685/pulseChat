"use client";

import {
  Children,
  isValidElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import { Check, Copy } from "lucide-react";
import ReactMarkdown, { type Components } from "react-markdown";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/cn";
import {
  escapeUnclosedCodeFences,
  getSafeLinkInfo,
} from "@/lib/messageContent";

const MARKDOWN_SANITIZE_SCHEMA = {
  ...defaultSchema,
  tagNames: [
    "p",
    "br",
    "strong",
    "em",
    "del",
    "code",
    "pre",
    "blockquote",
    "ul",
    "ol",
    "li",
    "a",
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
  ],
  attributes: {
    a: ["href"],
    code: [["className", /^language-[a-zA-Z0-9_+-]+$/]],
  },
  protocols: {
    href: ["http", "https", "mailto"],
  },
};

const REMARK_PLUGINS = [remarkGfm, remarkBreaks];
const REHYPE_PLUGINS = [[rehypeSanitize, MARKDOWN_SANITIZE_SCHEMA]] as const;

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function renderTextWithMentions(
  text: string,
  mentionedUserIds: string[] | undefined,
  mentionNamesById: Record<string, string> | undefined,
  currentUserId: string | undefined,
  isMe: boolean
): ReactNode {
  if (!mentionedUserIds || mentionedUserIds.length === 0 || !mentionNamesById) {
    return text;
  }

  const targets = mentionedUserIds
    .map((id) => ({ id, name: mentionNamesById[id] }))
    .filter((t): t is { id: string; name: string } => Boolean(t.name))
    .sort((a, b) => b.name.length - a.name.length);

  if (targets.length === 0) return text;

  const pattern = targets.map((t) => `@${escapeRegExp(t.name)}`).join("|");
  const re = new RegExp(`(${pattern})`, "g");
  const parts = text.split(re);

  if (parts.length === 1) return text;

  const nameToId = new Map<string, string>();
  for (const t of targets) {
    nameToId.set(`@${t.name}`, t.id);
  }

  return parts.map((part, i) => {
    const matchedUserId = nameToId.get(part);
    if (!matchedUserId) {
      return <span key={i}>{part}</span>;
    }
    const isSelfMention = Boolean(
      currentUserId && matchedUserId === currentUserId
    );
    return (
      <span
        key={i}
        className={cn(
          "inline-flex items-center rounded px-1 py-0.5 font-medium",
          isSelfMention
            ? isMe
              ? "bg-canvas/25 text-on-accent font-semibold"
              : "bg-accent-soft text-text font-semibold"
            : isMe
              ? "bg-canvas/25 text-on-accent"
              : "bg-accent-soft text-accent-text"
        )}
      >
        {part}
      </span>
    );
  });
}

function decorateChildrenWithMentions(
  children: ReactNode,
  mentionedUserIds: string[] | undefined,
  mentionNamesById: Record<string, string> | undefined,
  currentUserId: string | undefined,
  isMe: boolean
): ReactNode {
  if (!mentionedUserIds || mentionedUserIds.length === 0 || !mentionNamesById) {
    return children;
  }
  return Children.map(children, (child) => {
    if (typeof child === "string") {
      return renderTextWithMentions(
        child,
        mentionedUserIds,
        mentionNamesById,
        currentUserId,
        isMe
      );
    }
    return child;
  });
}

export function CodeBlockCard({
  code,
  language,
}: {
  code: string;
  language?: string;
}) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const handleCopyCode = useCallback(async () => {
    try {
      await navigator.clipboard?.writeText(code);
      setCopied(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  }, [code]);

  return (
    <div className="my-1.5 rounded-control border border-border bg-canvas/80 text-text overflow-hidden text-left">
      <div className="flex items-center justify-between gap-2 border-b border-border bg-surface-raised/80 px-3 py-1.5">
        <span className="font-mono text-2xs text-text-muted">
          {language ?? "code"}
        </span>
        <button
          type="button"
          onClick={handleCopyCode}
          aria-label={copied ? "Code copied" : "Copy code"}
          className="min-h-6 min-w-6 inline-flex items-center gap-1 rounded-control px-2 py-0.5 text-2xs font-medium text-text-secondary hover:bg-surface hover:text-text transition duration-fast cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-success" aria-hidden="true" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" aria-hidden="true" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-xs leading-relaxed text-text">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function extractTextContent(node: ReactNode): string {
  if (typeof node === "string") return node;
  if (typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(extractTextContent).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return extractTextContent(node.props.children);
  }
  return "";
}

export interface MarkdownContentProps {
  content: string;
  isMe: boolean;
  mentionedUserIds?: string[];
  mentionNamesById?: Record<string, string>;
  currentUserId?: string;
}

export default function MarkdownContent({
  content,
  isMe,
  mentionedUserIds,
  mentionNamesById,
  currentUserId,
}: MarkdownContentProps) {
  const safeContent = useMemo(
    () => escapeUnclosedCodeFences(content),
    [content]
  );

  const components: Components = useMemo(() => {
    const decorate = (children: ReactNode) =>
      decorateChildrenWithMentions(
        children,
        mentionedUserIds,
        mentionNamesById,
        currentUserId,
        isMe
      );

    const HeadingAsBold = ({ children }: { children?: ReactNode }) => (
      <p className="my-1 first:mt-0 last:mb-0 font-semibold">
        {decorate(children)}
      </p>
    );

    return {
      h1: HeadingAsBold,
      h2: HeadingAsBold,
      h3: HeadingAsBold,
      h4: HeadingAsBold,
      h5: HeadingAsBold,
      h6: HeadingAsBold,
      p: ({ children }) => (
        <p className="my-1 first:mt-0 last:mb-0">{decorate(children)}</p>
      ),
      strong: ({ children }) => (
        <strong className="font-semibold">{decorate(children)}</strong>
      ),
      em: ({ children }) => <em className="italic">{decorate(children)}</em>,
      del: ({ children }) => (
        <del className="line-through opacity-80">{decorate(children)}</del>
      ),
      blockquote: ({ children }) => (
        <blockquote
          className={cn(
            "my-1.5 border-l-2 pl-2.5 italic",
            isMe
              ? "border-on-accent/60 text-on-accent/90"
              : "border-accent text-text-secondary"
          )}
        >
          {children}
        </blockquote>
      ),
      ul: ({ children }) => (
        <ul className="my-1 list-disc pl-5 space-y-0.5">{children}</ul>
      ),
      ol: ({ children }) => (
        <ol className="my-1 list-decimal pl-5 space-y-0.5">{children}</ol>
      ),
      li: ({ children }) => <li>{decorate(children)}</li>,
      a: ({ href, children }) => {
        const info = getSafeLinkInfo(href);
        if (!info) {
          return <span>{decorate(children)}</span>;
        }
        return (
          <a
            href={info.safeHref}
            target="_blank"
            rel="noopener noreferrer nofollow ugc"
            title={info.hostLabel}
            className={cn(
              "group/link relative inline underline underline-offset-2 break-all transition duration-fast",
              isMe
                ? "text-on-accent hover:text-on-accent/80"
                : "text-accent-text hover:text-accent-hover"
            )}
          >
            {children}
            <span className="sr-only"> ({info.hostLabel})</span>
          </a>
        );
      },
      pre: ({ children }) => {
        const firstChild = Children.toArray(children)[0];
        let language: string | undefined;
        let codeText = "";
        if (
          isValidElement<{ className?: string; children?: ReactNode }>(
            firstChild
          )
        ) {
          const el = firstChild as ReactElement<{
            className?: string;
            children?: ReactNode;
          }>;
          const match = /language-([a-zA-Z0-9_+-]+)/.exec(
            el.props.className ?? ""
          );
          if (match) language = match[1];
          codeText = extractTextContent(el.props.children).replace(/\n$/, "");
        } else {
          codeText = extractTextContent(children).replace(/\n$/, "");
        }
        return <CodeBlockCard code={codeText} language={language} />;
      },
      code: ({ children }) => (
        <code
          className={cn(
            "rounded px-1.5 py-0.5 font-mono text-xs",
            isMe
              ? "bg-canvas/25 text-on-accent"
              : "bg-canvas/70 border border-border text-text"
          )}
        >
          {children}
        </code>
      ),
    };
  }, [currentUserId, isMe, mentionNamesById, mentionedUserIds]);

  return (
    <ReactMarkdown
      remarkPlugins={REMARK_PLUGINS}
      rehypePlugins={REHYPE_PLUGINS as never}
      components={components}
    >
      {safeContent}
    </ReactMarkdown>
  );
}
