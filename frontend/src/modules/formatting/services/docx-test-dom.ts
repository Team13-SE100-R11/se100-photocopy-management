import { JSDOM } from "jsdom";
import { afterAll, vi } from "vitest";

// Keep Node's Blob (arrayBuffer) and supply just the two browser XML APIs.
const { window } = new JSDOM();
vi.stubGlobal("DOMParser", window.DOMParser);
vi.stubGlobal("XMLSerializer", window.XMLSerializer);
afterAll(() => {
  vi.unstubAllGlobals();
  window.close();
});
