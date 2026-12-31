import { afterEach, vi } from "vitest";
import { cleanup } from "@testing-library/react";

afterEach(() => cleanup());

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: vi.fn().mockImplementation((query: string) => ({
    matches: false, media: query, onchange: null,
    addListener: vi.fn(), removeListener: vi.fn(),
    addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
  })),
});
Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => 800 });
class TestResizeObserver implements ResizeObserver {
  observe() { /* test geometry is fixed */ }
  unobserve() { /* test geometry is fixed */ }
  disconnect() { /* test geometry is fixed */ }
}
class TestIntersectionObserver implements IntersectionObserver {
  root = null;
  rootMargin = "0px";
  thresholds = [0];
  observe() { /* test does not scroll */ }
  unobserve() { /* test does not scroll */ }
  disconnect() { /* test does not scroll */ }
  takeRecords() { return []; }
}
globalThis.ResizeObserver = TestResizeObserver;
globalThis.IntersectionObserver = TestIntersectionObserver;
