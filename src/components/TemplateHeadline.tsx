"use client";

import React from "react";

interface TemplateHeadlineProps {
  text: string;
  isDaily?: boolean;
  compact?: boolean;
}

export function TemplateHeadline({ text, isDaily = false, compact = false }: TemplateHeadlineProps) {
  const sizeClass = compact ? "t-title" : "t-display";

  if (isDaily) {
    return <h2 className={`${sizeClass} text-[var(--text-primary)] break-words m-0`}>“{text}”</h2>;
  }

  const parts = text.split(/(\{[^}]+\})/g);
  return (
    <h2 className={`${sizeClass} text-[var(--text-primary)] break-words m-0`}>
      {parts.map((part, idx) => {
        if (part.startsWith("{") && part.endsWith("}")) {
          return (
            <span
              key={idx}
              className="inline-block bg-[var(--accent-soft)] text-[var(--accent)] px-2 py-0 mx-1 rounded-[8px] align-baseline max-w-full break-words"
            >
              {part}
            </span>
          );
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </h2>
  );
}
