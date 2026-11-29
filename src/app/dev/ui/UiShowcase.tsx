"use client";

import { useState } from "react";
import { Plus, Send, Settings, Trash2 } from "lucide-react";
import {
  Avatar,
  Badge,
  Button,
  Checkbox,
  IconButton,
  Input,
  Modal,
  Skeleton,
  Spinner,
  Textarea,
} from "@/components/ui";

export default function UiShowcase() {
  const [modalOpen, setModalOpen] = useState(false);
  const [checked, setChecked] = useState(true);

  return (
    <div className="min-h-dvh bg-canvas text-text p-8 max-w-4xl mx-auto space-y-10">
      <header className="border-b border-border pb-4">
        <h1 className="text-xl font-semibold">PulseChat UI Primitives</h1>
        <p className="text-xs text-text-muted mt-1 font-mono">
          /dev/ui — development-only showcase (hidden in production)
        </p>
      </header>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-text-secondary uppercase tracking-wider">
          Buttons
        </h2>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="primary">Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">Danger</Button>
          <Button variant="primary" size="sm">
            Small
          </Button>
          <Button variant="primary" loading>
            Loading…
          </Button>
          <Button variant="primary" disabled>
            Disabled
          </Button>
        </div>
        <div className="flex items-center gap-2 pt-1">
          <IconButton aria-label="Add" variant="primary">
            <Plus className="h-4 w-4" />
          </IconButton>
          <IconButton aria-label="Send" variant="secondary">
            <Send className="h-4 w-4" />
          </IconButton>
          <IconButton aria-label="Settings" variant="ghost">
            <Settings className="h-4 w-4" />
          </IconButton>
          <IconButton aria-label="Delete" variant="danger">
            <Trash2 className="h-4 w-4" />
          </IconButton>
        </div>
      </section>

      <section className="space-y-3 max-w-md">
        <h2 className="text-sm font-semibold text-text-secondary uppercase tracking-wider">
          Inputs, Textarea & Checkbox
        </h2>
        <Input
          label="Display name"
          placeholder="Enter a display name"
          hint="Max 24 characters"
        />
        <Input
          label="Room name"
          defaultValue="bad room!"
          error="Room ID contains invalid characters."
        />
        <Textarea
          label="Description"
          rows={2}
          placeholder="Short description…"
        />
        <Checkbox
          label="Private room (members only)"
          checked={checked}
          onChange={(e) => setChecked(e.target.checked)}
        />
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-text-secondary uppercase tracking-wider">
          Avatars & Badges
        </h2>
        <div className="flex items-center gap-4">
          <Avatar name="Alice Smith" color="#6366f1" size="sm" status="online" />
          <Avatar
            name="Bob Jones"
            color="#10b981"
            size="md"
            status="reconnecting"
          />
          <Avatar name="Charlie" color="#ec4899" size="lg" variant="color" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="count" tone="neutral">
            4
          </Badge>
          <Badge variant="count" tone="accent">
            12
          </Badge>
          <Badge variant="status" tone="success">
            Connected
          </Badge>
          <Badge variant="status" tone="warning">
            Reconnecting
          </Badge>
          <Badge variant="status" tone="danger">
            Rate limited
          </Badge>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-text-secondary uppercase tracking-wider">
          Spinner, Skeleton & Modal
        </h2>
        <div className="flex items-center gap-4">
          <Spinner size="sm" />
          <Spinner size="md" />
          <Spinner size="lg" />
        </div>
        <div className="space-y-2 max-w-sm">
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
        </div>
        <Button variant="secondary" onClick={() => setModalOpen(true)}>
          Open Modal
        </Button>
        <Modal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          title="Sample Dialog"
          description="Focus is trapped inside this modal. Press Escape or click the backdrop to close."
        >
          <div className="flex justify-end gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => setModalOpen(false)}
            >
              Confirm
            </Button>
          </div>
        </Modal>
      </section>
    </div>
  );
}
