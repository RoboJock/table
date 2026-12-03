"use client";

import { useState } from "react";

export function Fold({
  title,
  summary,
  tab,
  defaultOpen = false,
  children,
}: {
  title: string;
  summary: string;
  tab?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <details
      className="fold"
      data-tab={tab}
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>
        <strong>{title}</strong>
        <span>{summary}</span>
      </summary>
      <div className="fold-body">{children}</div>
    </details>
  );
}
