// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Avatar, Button, Input, Modal } from "@/components/ui";

vi.mock("next/image", () => ({
  default: ({
    src,
    alt,
    ...rest
  }: {
    src: string;
    alt: string;
    [key: string]: unknown;
  }) => {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={alt} {...rest} />;
  },
}));

afterEach(() => {
  cleanup();
});

describe("UI primitives", () => {
  it("Modal renders in a portal, closes on Escape and scrim click, and restores focus", () => {
    const onClose = vi.fn();
    const trigger = document.createElement("button");
    trigger.textContent = "Trigger";
    document.body.appendChild(trigger);
    trigger.focus();

    const { rerender } = render(
      <Modal
        open={true}
        onClose={onClose}
        title="Confirm action"
        description="Are you sure?"
      >
        <Button onClick={onClose}>OK</Button>
      </Modal>
    );

    const dialog = screen.getByRole("dialog");
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(screen.getByText("Confirm action")).toBeTruthy();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(dialog);
    expect(onClose).toHaveBeenCalledTimes(2);

    rerender(
      <Modal
        open={false}
        onClose={onClose}
        title="Confirm action"
        description="Are you sure?"
      >
        <Button onClick={onClose}>OK</Button>
      </Modal>
    );

    expect(document.activeElement).toBe(trigger);
    document.body.removeChild(trigger);
  });

  it("Avatar respects variant='color' even when an image URL is present", () => {
    const { rerender } = render(
      <Avatar
        name="Alice Smith"
        color="#6366f1"
        image="https://lh3.googleusercontent.com/a/test"
        variant="photo"
      />
    );
    expect(screen.getByRole("img", { name: "Alice Smith" })).toBeTruthy();

    rerender(
      <Avatar
        name="Alice Smith"
        color="#6366f1"
        image="https://lh3.googleusercontent.com/a/test"
        variant="color"
      />
    );
    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.getByText("AS")).toBeTruthy();
  });

  it("Input wires label, aria-invalid, and aria-describedby for error messages", () => {
    render(<Input label="Username" error="Username is required." />);
    const input = screen.getByLabelText("Username");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    const errorId = input.getAttribute("aria-describedby");
    expect(errorId).toBeTruthy();
    expect(document.getElementById(errorId!)?.textContent).toBe(
      "Username is required."
    );
  });

  it("Button disables interaction and sets aria-busy while loading", () => {
    render(<Button loading>Saving</Button>);
    const btn = screen.getByRole("button") as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    expect(btn.getAttribute("aria-busy")).toBe("true");
  });
});
