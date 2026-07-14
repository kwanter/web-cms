/* eslint-disable @next/next/no-img-element */
import React from "react";
import "@testing-library/jest-dom/vitest";
import { vi } from "vitest";

// server-only throws at import time outside Next's server bundle rewrite.
vi.mock("server-only", () => ({}));


class ResizeObserverMock {
  observe() {}

  unobserve() {}

  disconnect() {}
}

vi.stubGlobal("ResizeObserver", ResizeObserverMock);

const storageMock = {
  getItem: vi.fn(() => null),
  setItem: vi.fn(),
  removeItem: vi.fn(),
  clear: vi.fn(),
};

Object.defineProperty(window, "localStorage", {
  value: storageMock,
  configurable: true,
});

vi.mock("next/image", () => ({
  default: ({
    fill: _fill,
    priority: _priority,
    alt,
    ...props
  }: React.ImgHTMLAttributes<HTMLImageElement> & {
    fill?: boolean;
    priority?: boolean;
  }) => (
    <img alt={alt ?? ""} {...props} />
  ),
}));

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));
