import { afterEach, expect, it, vi } from "vitest";

type Rep = { tag: string; children: Rep[] };

const fixtures: Element[] = [];
let run = 0;

afterEach(() => {
  fixtures.splice(0).forEach((el) => {
    el.remove();
  });
  vi.restoreAllMocks();
});

/** MakeSkele runs on import and logs `{ nodes }`; import it fresh and return what it logged. */
async function runMakeSkele(): Promise<Rep[]> {
  const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
  vi.spyOn(console, "trace").mockImplementation(() => undefined);
  // query string forces a fresh module instance, so the bookmarklet runs again
  await import(/* @vite-ignore */ `./MakeSkele.ts?run=${String(++run)}`);
  const call = log.mock.calls.find(([arg]) => typeof arg === "object" && arg !== null && "nodes" in arg);
  if (!call) throw new Error("MakeSkele did not log nodes");
  return (call[0] as { nodes: Rep[] }).nodes;
}

const tags = (reps: Rep[]): string[] => reps.map((r) => r.tag);

it("skips SCRIPT and STYLE children in the light DOM", async () => {
  const wrap = document.createElement("section");
  wrap.innerHTML = "<style></style><script></script><p>hi</p>";
  document.body.append(wrap);
  fixtures.push(wrap);

  const [body] = await runMakeSkele();
  const section = body.children.find((r) => r.tag === "SECTION");
  expect(section && tags(section.children)).toEqual(["P"]);
});

it("skips SCRIPT and STYLE at the top level of a shadow root", async () => {
  const host = document.createElement("div");
  host.attachShadow({ mode: "open" }).innerHTML = "<style></style><script></script><button>Save</button>";
  document.body.append(host);
  fixtures.push(host);

  const nodes = await runMakeSkele();
  // nodes[0] is the document body; the shadow root's top-level children follow
  expect(tags(nodes.slice(1))).toEqual(["BUTTON"]);
});

it("skips a same-origin iframe document that has no body", async () => {
  const frame = document.createElement("iframe");
  const url = URL.createObjectURL(new Blob(['<svg xmlns="http://www.w3.org/2000/svg"/>'], { type: "image/svg+xml" }));
  const loaded = new Promise((resolve) => {
    frame.addEventListener("load", resolve, { once: true });
  });
  frame.src = url;
  document.body.append(frame);
  fixtures.push(frame);
  await loaded;
  URL.revokeObjectURL(url);
  expect(frame.contentDocument?.body).toBeNull();

  const nodes = await runMakeSkele();
  expect(tags(nodes)).toEqual(["BODY"]);
});
