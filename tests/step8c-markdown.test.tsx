// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import MarkdownContent from "@/components/chat/MarkdownContent";
import MessageComposer from "@/components/chat/MessageComposer";
import { escapeUnclosedCodeFences, getSafeLinkInfo } from "@/lib/messageContent";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Step 8c: Safe Markdown rendering", () => {
  it("renders XSS corpus completely inert (no scripts, iframes, images, or dangerous links)", () => {
    const xssPayload = [
      `<script>alert("xss")</script>`,
      `<img src="x" onerror="alert(1)" />`,
      `[js link](javascript:alert(1))`,
      `[data link](data:text/html,<script>alert(1)</script>)`,
      `<iframe src="https://evil.example/embed"></iframe>`,
      `<div><b><svg onload="alert(1)"></svg></b></div>`,
      `![md img](https://evil.example/tracker.png)`,
      `| col1 | col2 |\n| --- | --- |\n| a | b |`,
      `**unclosed _bold [broken(link`,
    ].join("\n\n");

    const { container } = render(
      <MarkdownContent content={xssPayload} isMe={false} />
    );

    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("iframe")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("svg")).toBeNull();
    expect(container.querySelector("table")).toBeNull();

    const links = Array.from(container.querySelectorAll("a"));
    for (const link of links) {
      const href = link.getAttribute("href") ?? "";
      expect(href.toLowerCase()).not.toMatch(/^(javascript|data|vbscript):/);
    }
  });

  it("renders allowed syntax, headings as bold text, safe links with hostname & rel, and Copy code blocks", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    const md = [
      `# Heading One`,
      `**bold** *italic* ~~strike~~ \`inline()\``,
      `> Quoted thought`,
      `- First item\n- Second item`,
      `1. Step one\n2. Step two`,
      `Visit https://example.com/path or mailto:team@example.com`,
      "```ts\nconst x = 42;\n```",
    ].join("\n\n");

    const { container } = render(<MarkdownContent content={md} isMe={false} />);

    // Headings render as bold <p>, never <h1>-<h6>
    expect(container.querySelector("h1,h2,h3,h4,h5,h6")).toBeNull();
    expect(screen.getByText("Heading One").className).toContain("font-semibold");

    expect(container.querySelector("strong")?.textContent).toBe("bold");
    expect(container.querySelector("em")?.textContent).toBe("italic");
    expect(container.querySelector("del")?.textContent).toBe("strike");
    expect(container.querySelector("blockquote")).toBeTruthy();
    expect(container.querySelector("ul")).toBeTruthy();
    expect(container.querySelector("ol")).toBeTruthy();

    // Safe link attributes and hostname hover/focus title
    const extLink = container.querySelector<HTMLAnchorElement>(
      'a[href="https://example.com/path"]'
    );
    expect(extLink).toBeTruthy();
    expect(extLink?.getAttribute("target")).toBe("_blank");
    expect(extLink?.getAttribute("rel")).toBe(
      "noopener noreferrer nofollow ugc"
    );
    expect(extLink?.getAttribute("title")).toBe("example.com");

    // Code block language label & Copy button
    expect(screen.getByText("ts")).toBeTruthy();
    const copyBtn = screen.getByRole("button", { name: "Copy code" });
    fireEvent.click(copyBtn);
    expect(writeText).toHaveBeenCalledWith("const x = 42;");

    const results = await axe(container, {
      rules: { "color-contrast": { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });

  it("renders mention chips in prose but NEVER inside inline code or fenced code blocks", () => {
    const md = "Hey @Maya check `@Maya` and:\n```txt\n@Maya\n```";
    const { container } = render(
      <MarkdownContent
        content={md}
        isMe={false}
        mentionedUserIds={["u-maya"]}
        mentionNamesById={{ "u-maya": "Maya" }}
        currentUserId="u-me"
      />
    );

    // One mention chip in prose
    const chips = container.querySelectorAll("span.bg-accent-soft");
    expect(chips.length).toBe(1);
    expect(chips[0].textContent).toBe("@Maya");

    // Inline code and code block keep plain text with no mention chip inside
    const codeNodes = Array.from(container.querySelectorAll("code"));
    expect(codeNodes.length).toBe(2);
    for (const node of codeNodes) {
      expect(node.querySelector("span.bg-accent-soft")).toBeNull();
    }
  });

  it("handles unclosed code fences safely and renders a 2000-char message quickly", () => {
    expect(escapeUnclosedCodeFences("```ts\nconst a = 1;")).toContain("\\`\\`\\`");
    expect(getSafeLinkInfo("javascript:alert(1)")).toBeNull();
    expect(getSafeLinkInfo("https://docs.example.com/a")?.hostLabel).toBe(
      "docs.example.com"
    );

    const largeMsg = ("**Bold** *italic* `code` https://example.com/a\n").repeat(
      42
    ).slice(0, 2000);
    const start = performance.now();
    render(<MarkdownContent content={largeMsg} isMe={false} />);
    const elapsed = performance.now() - start;
    expect(elapsed).toBeLessThan(2500);
  });

  it("toggles accessible collapsible formatting hint in MessageComposer with no axe violations", async () => {
    const { container } = render(
      <MessageComposer
        connected={true}
        roomLabel="#general"
        onSendMessage={vi.fn()}
        onDraftChange={vi.fn()}
        onStopTyping={vi.fn()}
      />
    );

    const toggle = screen.getByRole("button", { name: "Formatting" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("**bold**")).toBeTruthy();

    const results = await axe(container, {
      rules: { "color-contrast": { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });
});
