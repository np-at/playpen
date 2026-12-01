import { afterEach, beforeEach, expect, it, vi } from "vitest";
import textSpacingUrl from "./TextSpacing.ts?inlineTS";
import focusOutlineUrl from "./ForceFocusOutline.ts?inlineTS";
import duplicateIdsUrl from "./dupeIdCheck.ts?inlineTS";
import tabOrderUrl from "./TabOrder.ts?inlineTS";
import focusObscuredUrl from "./FocusObscured.ts?inlineTS";
import targetSizeUrl from "./TargetSize.ts?inlineTS";
import pathifyUrl from "./Pathify.ts?inlineTS";
import namedLinksUrl from "./NamedLinkSemantics.ts?inlineTS";
import explicitNamesUrl from "./IdentifyExplicitNames.ts?inlineTS";
import makeSkeleUrl from "./MakeSkele.ts?inlineTS";
import focusStyleUrl from "./FocusStyleCheck.ts?inlineTS";
import focusTraceUrl from "./fcs.ts?inlineTS";
import hoverTestUrl from "./HoverTest.ts?inlineTS";
import imageAltUrl from "./ShowImageAlt.ts?inlineTS";
import findDuplicateIdsUrl from "./FindDuplicateIds.ts?inlineTS";
import imageCheckUrl from "./ImageCheck.ts?inlineTS";
import textObserverUrl from "./TextObserver.ts?inlineTS";
import axifyUrl from "./Axify.ts?inlineTS";
import axifyTargetedUrl from "./AxifyTargeted.ts?inlineTS";
import headingsUrl from "./showHeadings.ts?inlineTS";
import monitorUrl from "./MonitorAriaLive.ts?inlineTS";
import type { AxeResults } from "axe-core";

function required<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error("Missing bookmarklet fixture element or document");
  return value;
}

let frame: HTMLIFrameElement;
let fixture: Document;
let shadow: ShadowRoot;
let nested: Document;

function loadFrame(frame: HTMLIFrameElement, parent: HTMLElement): Promise<void> {
  return new Promise((resolve) => {
    frame.addEventListener(
      "load",
      () => {
        resolve();
      },
      { once: true },
    );
    frame.srcdoc = `<!doctype html><html><head><style>p, button { font-size: 20px; line-height: 20px; }
      p { letter-spacing: 0px; word-spacing: 0px; margin-bottom: 0px; }
      button:focus { outline: 0px none; }</style></head><body><p>Page content</p><button>Focus target</button></body></html>`;
    parent.appendChild(frame);
  });
}

beforeEach(async () => {
  // Run the actual URL in a separate page realm, with no imported application modules.
  frame = document.createElement("iframe");
  await loadFrame(frame, document.body);
  fixture = required(frame.contentDocument);
  const host = fixture.createElement("div");
  fixture.body.appendChild(host);
  shadow = host.attachShadow({ mode: "open" });
  shadow.innerHTML =
    "<p style='font-size:20px;line-height:20px;letter-spacing:0px;word-spacing:0px;margin-bottom:0px'>Shadow content</p>";
  const child = fixture.createElement("iframe");
  await loadFrame(child, fixture.body);
  nested = required(child.contentDocument);
});

afterEach(() => {
  vi.restoreAllMocks();
  frame.remove();
});

function runBookmarklet(url: string): void {
  expect(url.startsWith("javascript:")).toBe(true);
  required(fixture.defaultView).location.href = url;
}

function owned(root: Document | ShadowRoot, tool: string): Element[] {
  return Array.from(root.querySelectorAll(`[data-a11y-playpen-tool="${tool}"]`));
}

function style(element: Element): CSSStyleDeclaration {
  return required(element.ownerDocument.defaultView).getComputedStyle(element);
}

it("runs the bundled Text Spacing URL across documents and shadow roots, toggles off, and reactivates", async () => {
  const roots = [fixture, shadow, nested];
  const paragraphs = roots.map((root) => required(root.querySelector("p")));
  const before = paragraphs.map((p) => [style(p).lineHeight, style(p).letterSpacing, style(p).wordSpacing, style(p).marginBottom]);
  const originalBody = fixture.body;
  const originalUrl = fixture.URL;
  const pageStyle = required(fixture.querySelector("style"));

  for (let cycle = 0; cycle < 2; cycle++) {
    runBookmarklet(textSpacingUrl);
    await expect.poll(() => roots.map((root) => owned(root, "text-spacing").length)).toEqual([1, 1, 1]);
    for (const paragraph of paragraphs) {
      expect(style(paragraph).lineHeight).toBe("30px");
      expect(style(paragraph).letterSpacing).toBe("2.4px");
      expect(style(paragraph).wordSpacing).toBe("3.2px");
      expect(style(paragraph).marginBottom).toBe("40px");
    }

    runBookmarklet(textSpacingUrl);
    await expect.poll(() => roots.map((root) => owned(root, "text-spacing").length)).toEqual([0, 0, 0]);
    expect(paragraphs.map((p) => [style(p).lineHeight, style(p).letterSpacing, style(p).wordSpacing, style(p).marginBottom])).toEqual(
      before,
    );
    expect(pageStyle.isConnected).toBe(true);
    expect(fixture.body).toBe(originalBody);
    expect(fixture.URL).toBe(originalUrl);
  }
});

it("keeps independently bundled tools active when another tool is toggled off", async () => {
  const button = required(fixture.querySelector("button"));
  button.focus();
  const originalOutline = style(button).outlineWidth;

  runBookmarklet(textSpacingUrl);
  await expect.poll(() => owned(fixture, "text-spacing").length).toBe(1);
  runBookmarklet(focusOutlineUrl);
  await expect.poll(() => style(button).outlineWidth).toBe("5px");

  runBookmarklet(textSpacingUrl);
  await expect.poll(() => owned(fixture, "text-spacing").length).toBe(0);
  expect(style(button).outlineWidth).toBe("5px");
  expect(fixture.activeElement).toBe(button);

  runBookmarklet(focusOutlineUrl);
  await expect.poll(() => style(button).outlineWidth).toBe(originalOutline);
  for (const root of [fixture, shadow, nested]) {
    expect(root.querySelector("[data-a11y-playpen-tool]")).toBeNull();
  }
});

it("reports duplicate IDs, highlights their elements, and removes the panel and highlights on Close", async () => {
  const content = fixture.createElement("section");
  content.innerHTML = '<p id="repeated">First duplicate</p><p id="repeated">Second duplicate</p><p id="unique">Unique</p>';
  fixture.body.appendChild(content);
  const originalMarkup = content.outerHTML;
  const dialogSelector = 'dialog[data-a11y-playpen-tool="duplicate-id-check"]';
  const highlights = () => fixture.querySelectorAll('[data-a11y-overlay-group="duplicate-id"]');

  runBookmarklet(duplicateIdsUrl);
  await expect.poll(() => fixture.querySelector(dialogSelector)).not.toBeNull();
  const dialog = required(fixture.querySelector<HTMLDialogElement>(dialogSelector));
  expect(dialog.open).toBe(true);
  expect(Array.from(dialog.querySelectorAll("h2"), (heading) => heading.textContent)).toEqual(["repeated"]);
  const heading = required(dialog.querySelector("h2"));
  const entries = required(heading.nextElementSibling).querySelectorAll("li");
  expect(Array.from(entries, (entry) => entry.textContent)).toEqual([
    '<p id="repeated">First duplicate</p>',
    '<p id="repeated">Second duplicate</p>',
  ]);

  const mouseOver = () => new MouseEvent("mouseover", { bubbles: true });
  heading.dispatchEvent(mouseOver());
  expect(highlights()).toHaveLength(2);
  for (const [index, overlay] of Array.from(highlights()).entries()) {
    const target = required(content.querySelectorAll("p").item(index));
    const rect = target.getBoundingClientRect();
    expect(style(overlay).top).toBe(`${rect.top.toString()}px`);
    expect(style(overlay).width).toBe(`${rect.width.toString()}px`);
  }
  required(entries.item(0)).dispatchEvent(mouseOver());
  expect(highlights()).toHaveLength(1);

  required(dialog.querySelector("button")).click();
  expect(owned(fixture, "duplicate-id-check")).toHaveLength(0);
  expect(content.outerHTML).toBe(originalMarkup);

  // Closing must reset the bundle's lifecycle registry so a new invocation opens it again.
  runBookmarklet(duplicateIdsUrl);
  await expect.poll(() => fixture.querySelector(dialogSelector)?.getAttribute("open")).toBe("");
  expect(fixture.querySelectorAll(dialogSelector)).toHaveLength(1);
  runBookmarklet(duplicateIdsUrl);
  await expect.poll(() => owned(fixture, "duplicate-id-check")).toHaveLength(0);
  expect(content.outerHTML).toBe(originalMarkup);
});

it("reports a clean page without replacing a page-owned legacy panel element", async () => {
  const pagePanel = fixture.createElement("aside");
  pagePanel.id = "a11y-bookmarklet";
  pagePanel.textContent = "Page-owned content";
  fixture.body.appendChild(pagePanel);

  runBookmarklet(duplicateIdsUrl);
  const selector = 'dialog[data-a11y-playpen-tool="duplicate-id-check"]';
  await expect.poll(() => fixture.querySelector(selector)?.textContent).toContain("No duplicate IDs found");
  expect(fixture.querySelectorAll("#a11y-bookmarklet")).toHaveLength(1);
  expect(pagePanel.textContent).toBe("Page-owned content");
  expect(fixture.querySelector('[data-a11y-overlay-group="duplicate-id"]')).toBeNull();

  runBookmarklet(duplicateIdsUrl);
  await expect.poll(() => owned(fixture, "duplicate-id-check")).toHaveLength(0);
  expect(pagePanel.isConnected).toBe(true);
  expect(pagePanel.textContent).toBe("Page-owned content");
});

function tabBadges(group: string): HTMLElement[] {
  return Array.from(
    fixture.querySelectorAll<HTMLElement>(
      `[data-a11y-playpen-tool="tab-order"][data-a11y-overlay-group="${group}"] [data-tab-order-step]`,
    ),
  );
}

it("draws the bundled Tab Order path in computed order and records matching focus without divergence", async () => {
  fixture.body.innerHTML =
    '<button id="first" style="display:block">First</button><button id="second" style="display:block">Second</button>';
  const buttons = Array.from(fixture.querySelectorAll("button"));
  const originalMarkup = fixture.body.innerHTML;

  runBookmarklet(tabOrderUrl);
  await expect.poll(() => tabBadges("computed").length).toBe(2);
  expect(tabBadges("computed").map((badge) => badge.textContent)).toEqual(["1", "2"]);
  expect(tabBadges("computed").map((badge) => badge.dataset.tabOrderFlag)).toEqual([undefined, undefined]);
  const line = required(fixture.querySelector('svg[data-a11y-playpen-tool="tab-order"] polyline'));
  expect(line.getAttribute("points")).toBe(
    buttons
      .map((button) => {
        const rect = button.getBoundingClientRect();
        return `${String(rect.left + rect.width / 2)},${String(rect.top + rect.height / 2)}`;
      })
      .join(" "),
  );

  for (const button of buttons) button.focus();
  expect(tabBadges("recorded").map((badge) => badge.textContent)).toEqual(["1", "2"]);
  expect(tabBadges("recorded").map((badge) => badge.dataset.tabOrderFlag)).toEqual([undefined, undefined]);

  runBookmarklet(tabOrderUrl);
  await expect.poll(() => owned(fixture, "tab-order")).toHaveLength(0);
  required(buttons.at(0)).focus();
  // Let pending drawing callbacks run: neither they nor the focus listener may recreate overlays.
  await new Promise<void>((resolve) => {
    required(fixture.defaultView).requestAnimationFrame(() => {
      required(fixture.defaultView).requestAnimationFrame(() => {
        resolve();
      });
    });
  });
  expect(owned(fixture, "tab-order")).toHaveLength(0);
  expect(fixture.body.innerHTML).toBe(originalMarkup);
});

it("flags positive tabindex and backward jumps, records divergence, and resets recorded steps on reactivation", async () => {
  fixture.body.innerHTML =
    '<button id="first" style="display:block">First</button><button id="second" style="display:block">Second</button><button id="priority" tabindex="1" style="display:block">Priority</button>';
  const first = required(fixture.querySelector<HTMLButtonElement>("#first"));
  const second = required(fixture.querySelector<HTMLButtonElement>("#second"));
  const priority = required(fixture.querySelector<HTMLButtonElement>("#priority"));

  runBookmarklet(tabOrderUrl);
  await expect.poll(() => tabBadges("computed").length).toBe(3);
  expect(tabBadges("computed").map((badge) => badge.dataset.tabOrderFlag)).toEqual(["positive", "backward", undefined]);
  const firstComputedBox = required(required(tabBadges("computed").at(0)).parentElement);
  expect(style(firstComputedBox).top).toBe(`${priority.getBoundingClientRect().top.toString()}px`);

  first.focus();
  second.focus();
  expect(tabBadges("recorded").map((badge) => badge.textContent)).toEqual(["1", "2"]);
  expect(tabBadges("recorded").map((badge) => badge.dataset.tabOrderFlag)).toEqual(["divergent", "divergent"]);

  runBookmarklet(tabOrderUrl);
  await expect.poll(() => owned(fixture, "tab-order")).toHaveLength(0);
  runBookmarklet(tabOrderUrl);
  await expect.poll(() => tabBadges("computed").length).toBe(3);
  expect(tabBadges("recorded")).toHaveLength(0);
  priority.focus();
  expect(tabBadges("recorded").map((badge) => badge.textContent)).toEqual(["1"]);
  expect(tabBadges("recorded").map((badge) => badge.dataset.tabOrderFlag)).toEqual([undefined]);
});

function mountObscuredPage(): { covered: HTMLButtonElement; fine: HTMLButtonElement; deep: HTMLButtonElement; scroller: HTMLElement } {
  frame.style.width = "800px";
  frame.style.height = "600px";
  fixture.body.innerHTML = `
    <div id="cover" style="position:fixed;top:0;left:0;width:200px;height:60px;background:black;z-index:10"></div>
    <button id="covered" style="position:fixed;top:10px;left:20px;width:80px;height:30px">Covered</button>
    <button id="fine" style="position:fixed;top:100px;left:20px">Fine</button>
    <div id="scroller" style="position:fixed;top:150px;left:20px;width:150px;height:50px;overflow:auto">
      <div style="height:200px"></div><button id="deep">Deep</button>
    </div>`;
  return {
    covered: required(fixture.querySelector<HTMLButtonElement>("#covered")),
    fine: required(fixture.querySelector<HTMLButtonElement>("#fine")),
    deep: required(fixture.querySelector<HTMLButtonElement>("#deep")),
    scroller: required(fixture.querySelector<HTMLElement>("#scroller")),
  };
}

const obscuredRows = () =>
  Array.from(fixture.querySelectorAll<HTMLElement>('[data-a11y-playpen-tool="focus-obscured"] [data-obscured-status]'));

async function openObscuredPanel(): Promise<HTMLElement> {
  runBookmarklet(focusObscuredUrl);
  const selector = 'div[data-a11y-playpen-tool="focus-obscured"]:has(button)';
  await expect.poll(() => fixture.querySelector(selector)).not.toBeNull();
  return required(fixture.querySelector<HTMLElement>(selector));
}

function sweepButton(panel: HTMLElement): HTMLButtonElement {
  return required(Array.from(panel.querySelectorAll("button")).find((button) => button.textContent === "Sweep") ?? null);
}

it("checks obscured focus with the bundled URL and sweeps while restoring focus and nested scroll", async () => {
  const { covered, fine, deep, scroller } = mountObscuredPage();
  const originalMarkup = fixture.body.innerHTML;
  const panel = await openObscuredPanel();

  covered.focus();
  await expect.poll(() => obscuredRows().map((row) => row.dataset.obscuredStatus)).toEqual(["hidden"]);
  expect(required(obscuredRows().at(0)).textContent).toContain("Hidden (2.4.11 AA fail)");
  expect(required(obscuredRows().at(0)).textContent).toContain("#cover");
  const boxes = fixture.querySelectorAll('[data-a11y-playpen-tool="focus-obscured"][data-a11y-overlay-group="problem"]');
  expect(boxes).toHaveLength(2);

  fine.focus();
  const focused: EventTarget[] = [];
  const record = (event: Event) => {
    focused.push(required(event.target));
  };
  fixture.addEventListener("focusin", record);
  const sweep = sweepButton(panel);
  sweep.click();
  expect(sweep.disabled).toBe(true);
  await expect.poll(() => panel.dataset.sweep).toBe("done");
  fixture.removeEventListener("focusin", record);
  expect(sweep.disabled).toBe(false);
  expect(focused).toContain(deep);
  expect(focused).not.toContain(sweep);
  expect(fixture.activeElement).toBe(fine);
  expect(scroller.scrollTop).toBe(0);
  expect(obscuredRows().map((row) => row.dataset.obscuredStatus)).toEqual(["hidden"]);

  runBookmarklet(focusObscuredUrl);
  await expect.poll(() => owned(fixture, "focus-obscured")).toHaveLength(0);
  covered.focus();
  // Wait beyond the live-check settling period to detect a surviving focus listener/timer.
  await new Promise<void>((resolve) => {
    required(fixture.defaultView).setTimeout(resolve, 200);
  });
  expect(owned(fixture, "focus-obscured")).toHaveLength(0);
  expect(fixture.body.innerHTML).toBe(originalMarkup);
});

it("restores the page when the bundled Focus Not Obscured tool is toggled off mid-sweep", async () => {
  const { fine, deep, scroller } = mountObscuredPage();
  const panel = await openObscuredPanel();
  fine.focus();
  let reachedDeep = false;
  fixture.addEventListener("focusin", (event) => {
    if (event.target !== deep) return;
    reachedDeep = true;
    runBookmarklet(focusObscuredUrl);
  });
  sweepButton(panel).click();
  await expect.poll(() => reachedDeep).toBe(true);
  await expect.poll(() => panel.dataset.sweep).toBe("done");
  expect(owned(fixture, "focus-obscured")).toHaveLength(0);
  expect(fixture.activeElement).toBe(fine);
  expect(scroller.scrollTop).toBe(0);
});

function mountTargetSizePage(): HTMLElement {
  frame.style.width = "800px";
  frame.style.height = "600px";
  fixture.body.replaceChildren();
  const content = fixture.createElement("main");
  const button = (id: string, left: number, top: number, size: number) =>
    `<button id="${id}" style="position:fixed;left:${String(left)}px;top:${String(top)}px;width:${String(size)}px;height:${String(size)}px;margin:0;padding:0;border:0"></button>`;
  content.innerHTML =
    button("near-one", 10, 10, 16) +
    button("near-two", 28, 10, 16) +
    button("spaced", 10, 100, 16) +
    button("large", 10, 200, 30) +
    '<p style="position:fixed;left:10px;top:300px;font-size:12px;margin:0">Read the <a href="#">policy</a> first.</p>';
  fixture.body.appendChild(content);
  return content;
}

function targetShapes(): SVGRectElement[] {
  return Array.from(fixture.querySelectorAll<SVGRectElement>('svg[data-a11y-playpen-tool="target-size"] rect[data-status]'));
}

it("renders bundled Target Size results, switches AA/AAA, and rescans changed page targets", async () => {
  const content = mountTargetSizePage();
  const originalMarkup = content.outerHTML;
  runBookmarklet(targetSizeUrl);
  await expect.poll(() => targetShapes().length).toBe(4);
  const panel = required(fixture.querySelector<HTMLElement>('div[data-a11y-playpen-tool="target-size"]:has(button)'));
  const summary = required(panel.querySelector("p"));
  const circles = () => fixture.querySelectorAll('svg[data-a11y-playpen-tool="target-size"] circle');
  expect(targetShapes().map((shape) => shape.dataset.status)).toEqual(["fail", "fail", "pass-spacing", "exempt"]);
  expect(summary.textContent).toBe(
    "24×24: 2 fail, 0 verify, 1 exempt, 1 pass-spacing, 1 pass. Exempt and verify need a manual check.",
  );
  expect(circles()).toHaveLength(3);
  expect(Array.from(circles(), (circle) => circle.getAttribute("r"))).toEqual(["12", "12", "12"]);

  const aaa = required(panel.querySelector<HTMLInputElement>('input[type="checkbox"]'));
  aaa.click();
  expect(targetShapes().map((shape) => shape.dataset.status)).toEqual(["fail", "fail", "fail", "fail", "exempt"]);
  expect(summary.textContent).toContain("44×44: 4 fail");
  expect(circles()).toHaveLength(0);
  aaa.click();
  expect(targetShapes().map((shape) => shape.dataset.status)).toEqual(["fail", "fail", "pass-spacing", "exempt"]);
  expect(content.outerHTML).toBe(originalMarkup);

  // Results are a snapshot until the user requests another scan.
  required(content.querySelector("#near-two")).remove();
  expect(targetShapes().filter((shape) => shape.dataset.status === "fail")).toHaveLength(2);
  const rescan = required(panel.querySelector<HTMLButtonElement>("button[data-rescan]"));
  rescan.click();
  expect(targetShapes().map((shape) => shape.dataset.status)).toEqual(["pass-spacing", "pass-spacing", "exempt"]);
  rescan.click();
  expect(targetShapes()).toHaveLength(3);
  expect(circles()).toHaveLength(2);
  expect(fixture.querySelectorAll('svg[data-a11y-playpen-tool="target-size"]')).toHaveLength(1);

  runBookmarklet(targetSizeUrl);
  await expect.poll(() => owned(fixture, "target-size")).toHaveLength(0);
});

it("redraws Target Size geometry after resize and reactivates with fresh AA results", async () => {
  mountTargetSizePage();
  runBookmarklet(targetSizeUrl);
  await expect.poll(() => targetShapes().length).toBe(4);
  const spaced = required(fixture.querySelector<HTMLElement>("#spaced"));
  const spacingBox = required(targetShapes().find((shape) => shape.dataset.status === "pass-spacing") ?? null);
  expect(spacingBox.getAttribute("y")).toBe("100");
  spaced.style.top = "140px";
  required(fixture.defaultView).dispatchEvent(new Event("resize"));
  await expect.poll(() => spacingBox.getAttribute("y")).toBe("140");
  expect(required(fixture.querySelector('svg[data-a11y-playpen-tool="target-size"] circle[cy="148"]')).getAttribute("cx")).toBe("18");

  const aaa = required(fixture.querySelector<HTMLInputElement>('[data-a11y-playpen-tool="target-size"] input'));
  aaa.click();
  expect(aaa.checked).toBe(true);
  expect(targetShapes().filter((shape) => shape.dataset.status === "fail")).toHaveLength(4);

  runBookmarklet(targetSizeUrl);
  await expect.poll(() => owned(fixture, "target-size")).toHaveLength(0);
  required(fixture.defaultView).dispatchEvent(new Event("resize"));
  runBookmarklet(targetSizeUrl);
  await expect.poll(() => targetShapes().length).toBe(4);
  expect(required(fixture.querySelector<HTMLInputElement>('[data-a11y-playpen-tool="target-size"] input')).checked).toBe(false);
  expect(required(targetShapes().find((shape) => shape.dataset.status === "pass-spacing") ?? null).getAttribute("y")).toBe("140");
});

async function openPathify(): Promise<void> {
  runBookmarklet(pathifyUrl);
  await expect.poll(() => fixture.querySelector("#infoPanel")).not.toBeNull();
}

function pathifyKey(key: string): void {
  fixture.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
}

function pathifyOutput(): { selector: string; source: string } {
  return {
    selector: required(fixture.querySelector<HTMLInputElement>("#outputPanelForARC_input")).value,
    source: required(fixture.querySelector<HTMLTextAreaElement>("#outputPanelForARC_textarea")).value,
  };
}

it("selects and navigates page elements with bundled Pathify, captures their source, and exports the current selection", async () => {
  fixture.body.innerHTML =
    '<section id="targets"> Text <button id="first">First</button><button id="second">Second</button></section>';
  const first = required(fixture.querySelector<HTMLButtonElement>("#first"));
  const second = required(fixture.querySelector<HTMLButtonElement>("#second"));
  await openPathify();
  first.focus();
  expect(first.classList.contains("tempHighlight")).toBe(true);
  expect(required(fixture.querySelector("#infoPanel")).textContent).toBe("top-document :: #first");
  pathifyKey("ArrowRight");
  expect(first.classList.contains("tempHighlight")).toBe(false);
  expect(second.classList.contains("tempHighlight")).toBe(true);
  pathifyKey("Enter");
  expect(pathifyOutput()).toEqual({ selector: "top-document :: #second", source: '<button id="second">Second</button>\n' });
  const downloadText = (id: string) => {
    const href = required(fixture.querySelector<HTMLAnchorElement>(id)).href;
    expect(href).toMatch(/^data:text\/plain;charset=utf-8,/);
    return decodeURIComponent(href.slice(href.indexOf(",") + 1));
  };
  expect(downloadText("#allTargetsFileDownloadLinkReadable")).toContain(
    'top-document :: #second\n<button id="second">Second</button>',
  );
  expect(downloadText("#allTargetsFileDownloadLinkProcessed")).toContain(
    'top-document :: #second~~~//~~~<button id="second">Second</button>',
  );
  pathifyKey("ArrowLeft");
  expect(first.classList.contains("tempHighlight")).toBe(true);
  pathifyKey("ArrowUp");
  expect(required(fixture.querySelector("#targets")).classList.contains("tempHighlight")).toBe(true);
  pathifyKey("ArrowDown");
  expect(first.classList.contains("tempHighlight")).toBe(true);
  pathifyKey("h");
  expect(required(fixture.querySelector<HTMLElement>("#outputPanelForARC")).hidden).toBe(true);
  pathifyKey("h");
  expect(required(fixture.querySelector<HTMLElement>("#outputPanelForARC")).hidden).toBe(false);
});

it("captures Pathify selectors and source for open shadow roots and same-origin iframe elements", async () => {
  shadow.innerHTML = '<button id="shadow-save">Save</button>';
  nested.body.innerHTML = '<button id="frame-save">Save in frame</button>';
  await openPathify();
  required(shadow.querySelector<HTMLButtonElement>("button")).click();
  expect(pathifyOutput().selector).toContain(" > shadow-root(");
  expect(pathifyOutput().selector).toContain(" :: #shadow-save");
  expect(pathifyOutput().source).toBe('<button id="shadow-save">Save</button>\n');
  required(nested.querySelector<HTMLButtonElement>("button")).click();
  expect(pathifyOutput().selector).toContain(" > iframe(");
  expect(pathifyOutput().selector).toContain(" > document :: #frame-save");
  expect(pathifyOutput().source).toBe('<button id="frame-save">Save in frame</button>\n');
  required(fixture.querySelector<HTMLButtonElement>("#outputPanelForARC button")).click();
  expect(fixture.querySelector("#outputPanelForARC")).toBeNull();
  expect(fixture.querySelector("#xpathGetterStyles")).toBeNull();
});

it("scans bundled Named Link Semantics across roots and restores authored attributes and outlines on Close", async () => {
  frame.style.width = "800px";
  frame.style.height = "600px";
  const markup =
    '<a href="#destination" aria-label="Card" data-a11y-named-link="page-value" style="outline:1px solid green"><h2>Card title</h2><span tabindex="-1">Details</span></a>';
  const content = fixture.createElement("section");
  content.innerHTML = markup + '<a href="#destination">Ordinary link</a>';
  fixture.body.appendChild(content);
  shadow.innerHTML = markup;
  nested.body.innerHTML = '<div style="height:800px"></div>' + markup;
  const roots = [content, shadow, nested];
  const links = roots.map((root) => required(root.querySelector("a")));
  const headings = roots.map((root) => required(root.querySelector("h2")));
  const before = links.map((link) => link.outerHTML);

  runBookmarklet(namedLinksUrl);
  const panelSelector = 'div[data-a11y-playpen-tool="named-link-semantics"]';
  await expect.poll(() => fixture.querySelector(panelSelector)).not.toBeNull();
  const panel = required(fixture.querySelector<HTMLElement>(panelSelector));
  expect(required(panel.querySelector('[role="status"]')).textContent).toBe("3 links to review. 0 inaccessible frames skipped.");
  expect(panel.textContent).toContain('aria-label="Card"');
  expect(Array.from(panel.querySelectorAll("button[data-inspect]"), (button) => button.textContent)).toEqual([
    'a "Card titleDetails"',
    'h2 "Card title" — heading',
    'span "Details" — focusable',
    'a "Card titleDetails"',
    'h2 "Card title" — heading',
    'span "Details" — focusable',
    'a "Card titleDetails"',
    'h2 "Card title" — heading',
    'span "Details" — focusable',
  ]);
  for (const link of links) {
    expect(link.getAttribute("data-a11y-named-link")).toBe("link");
    expect(style(link).outlineWidth).toBe("3px");
    expect(style(link).outlineStyle).toBe("solid");
  }
  for (const heading of headings) {
    expect(heading.getAttribute("data-a11y-named-link")).toBe("descendant");
    expect(style(heading).outlineStyle).toBe("dashed");
  }
  expect(required(content.querySelectorAll("a").item(1)).hasAttribute("data-a11y-named-link")).toBe(false);

  // Inspecting an iframe result should reveal it inside that frame.
  expect(required(nested.defaultView).scrollY).toBe(0);
  required(panel.querySelectorAll<HTMLButtonElement>("button[data-inspect]").item(6)).click();
  await expect.poll(() => required(nested.defaultView).scrollY).toBeGreaterThan(0);

  required(panel.querySelector<HTMLButtonElement>("[data-close]")).click();
  for (const root of [fixture, shadow, nested]) expect(owned(root, "named-link-semantics")).toHaveLength(0);
  expect(links.map((link) => link.outerHTML)).toEqual(before);
  expect(links.map((link) => style(link).outlineWidth)).toEqual(["1px", "1px", "1px"]);
});

it("rescans Named Link Semantics without stale highlights and reports a genuinely inaccessible iframe", async () => {
  const content = fixture.createElement("section");
  content.innerHTML = '<a href="#destination" aria-label="Card"><h2>Card title</h2></a>';
  fixture.body.appendChild(content);
  const blocked = fixture.createElement("iframe");
  blocked.setAttribute("sandbox", "");
  await loadFrame(blocked, fixture.body);
  expect(blocked.contentDocument).toBeNull();

  runBookmarklet(namedLinksUrl);
  const selector = 'div[data-a11y-playpen-tool="named-link-semantics"]';
  await expect.poll(() => fixture.querySelector(selector)).not.toBeNull();
  const panel = required(fixture.querySelector<HTMLElement>(selector));
  const summary = required(panel.querySelector('[role="status"]'));
  expect(summary.textContent).toBe("1 link to review. 1 inaccessible frame skipped.");
  const link = required(content.querySelector("a"));
  const heading = required(content.querySelector("h2"));
  link.removeAttribute("aria-label");
  required(panel.querySelector<HTMLButtonElement>("[data-rescan]")).click();
  expect(summary.textContent).toBe("0 links to review. 1 inaccessible frame skipped.");
  expect(link.hasAttribute("data-a11y-named-link")).toBe(false);
  expect(heading.hasAttribute("data-a11y-named-link")).toBe(false);
  expect(panel.querySelectorAll("button[data-inspect]")).toHaveLength(0);

  link.setAttribute("aria-label", "New card");
  const rescan = required(panel.querySelector<HTMLButtonElement>("[data-rescan]"));
  rescan.click();
  rescan.click();
  expect(summary.textContent).toBe("1 link to review. 1 inaccessible frame skipped.");
  expect(panel.querySelectorAll("button[data-inspect]")).toHaveLength(2);
  expect(owned(fixture, "named-link-semantics").filter((element) => element.localName === "style")).toHaveLength(1);
  runBookmarklet(namedLinksUrl);
  await expect.poll(() => owned(fixture, "named-link-semantics")).toHaveLength(0);
  expect(link.hasAttribute("data-a11y-named-link")).toBe(false);
  expect(heading.hasAttribute("data-a11y-named-link")).toBe(false);
});

it("reports explicit naming methods for the selected subtree and removes its pointer selector after capture", async () => {
  fixture.body.innerHTML = `
    <label for="search">Search</label>
    <section id="selected" role="group" aria-label="Selected group">
      <input id="search">
      <button id="labelled" aria-label="Save">Icon</button>
      <span id="reference">Account</span><button id="referenced" aria-labelledby="reference">Icon</button>
      <label>Subscribe <input id="implicit" type="checkbox"></label>
    </section>`;
  const selected = required(fixture.querySelector<HTMLElement>("#selected"));
  const before = fixture.body.innerHTML;
  const report = vi.spyOn(required(fixture.defaultView).console, "dir").mockImplementation(() => undefined);
  runBookmarklet(explicitNamesUrl);
  await expect.poll(() => owned(fixture, "identify-explicit-names").length).toBe(1);
  selected.dispatchEvent(new PointerEvent("pointermove", { bubbles: true }));
  const pointer = required(owned(fixture, "identify-explicit-names").at(0) ?? null);
  expect(style(pointer).width).toBe(`${selected.getBoundingClientRect().width.toString()}px`);
  selected.click();
  expect(owned(fixture, "identify-explicit-names")).toHaveLength(0);
  const records = (label: string): unknown => required(report.mock.calls.find(([message]) => message === label) ?? null)[1];
  expect(records("hasAriaLabel: ")).toEqual([
    { name: "Selected group", labellingMethod: "aria-label", target: selected },
    { name: "Save", labellingMethod: "aria-label", target: fixture.querySelector("#labelled") },
  ]);
  expect(records("hasAriaLabeledBy: ")).toEqual([
    { name: "Account", labellingMethod: "aria-labelledby", target: fixture.querySelector("#referenced") },
  ]);
  expect(records("hasExternalLabel: ")).toEqual([
    { name: "Search", labellingMethod: "external label", target: fixture.querySelector("#search") },
    { name: "Subscribe", labellingMethod: "external label", target: fixture.querySelector("#implicit") },
  ]);
  expect(fixture.body.innerHTML).toBe(before);
  selected.click();
  expect(report).toHaveBeenCalledTimes(3);
  report.mockClear();
  runBookmarklet(explicitNamesUrl);
  await expect.poll(() => owned(fixture, "identify-explicit-names").length).toBe(1);
  required(fixture.querySelector<HTMLButtonElement>("#referenced")).click();
  expect(records("hasAriaLabel: ")).toEqual([]);
  expect(records("hasAriaLabeledBy: ")).toEqual([
    { name: "Account", labellingMethod: "aria-labelledby", target: fixture.querySelector("#referenced") },
  ]);
  expect(owned(fixture, "identify-explicit-names")).toHaveLength(0);
});

it("toggles and cancels bundled Identify Explicit Names without intercepting subsequent page clicks", async () => {
  const pageButton = required(fixture.querySelector("button"));
  let clicks = 0;
  pageButton.addEventListener("click", () => {
    clicks++;
  });
  const report = vi.spyOn(required(fixture.defaultView).console, "dir").mockImplementation(() => undefined);
  runBookmarklet(explicitNamesUrl);
  await expect.poll(() => owned(fixture, "identify-explicit-names").length).toBe(1);
  runBookmarklet(explicitNamesUrl);
  await expect.poll(() => owned(fixture, "identify-explicit-names").length).toBe(0);
  pageButton.click();
  expect(clicks).toBe(1);
  runBookmarklet(explicitNamesUrl);
  await expect.poll(() => owned(fixture, "identify-explicit-names").length).toBe(1);
  fixture.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  expect(owned(fixture, "identify-explicit-names")).toHaveLength(0);
  pageButton.click();
  expect(clicks).toBe(2);
  expect(report).not.toHaveBeenCalled();
});

type SkeletonNode = { tag: string; hash: string; children: SkeletonNode[]; sel: string; selectorRoot: string };
type SkeletonReport = { nodes: SkeletonNode[]; skippedRoots: unknown[] };

function skeletonReports(log: { mock: { calls: unknown[][] } }): SkeletonReport[] {
  return log.mock.calls
    .map(([value]) => value)
    .filter(
      (value): value is SkeletonReport => typeof value === "object" && value !== null && "nodes" in value && "skippedRoots" in value,
    );
}

it("builds bundled MakeSkele output for document, shadow, and iframe content while skipping scripts and styles", async () => {
  const section = fixture.createElement("section");
  section.id = "skeleton-section";
  section.innerHTML = '<style></style><script type="text/plain">ignored</script><p id="skeleton-text">Text</p>';
  fixture.body.appendChild(section);
  shadow.innerHTML = '<style></style><button id="shadow-node">Shadow</button>';
  nested.body.innerHTML = '<p id="frame-node">Frame text</p>';
  const blocked = fixture.createElement("iframe");
  blocked.setAttribute("sandbox", "");
  await loadFrame(blocked, fixture.body);
  const log = vi.spyOn(required(fixture.defaultView).console, "log").mockImplementation(() => undefined);

  runBookmarklet(makeSkeleUrl);
  await expect.poll(() => skeletonReports(log).length).toBe(1);
  const report = required(skeletonReports(log).at(0) ?? null);
  expect(report.nodes.map((node) => node.tag)).toEqual(["BODY", "BUTTON", "BODY"]);
  expect(report.skippedRoots).toHaveLength(1);
  const sectionRep = required(required(report.nodes.at(0) ?? null).children.find((node) => node.sel === "#skeleton-section") ?? null);
  expect(sectionRep.children.map((node) => node.tag)).toEqual(["P"]);
  expect(sectionRep.children.map((node) => node.sel)).toEqual(["#skeleton-text"]);
  expect(required(report.nodes.at(1) ?? null)).toMatchObject({ sel: "#shadow-node", selectorRoot: "shadow-root" });
  expect(required(report.nodes.at(2) ?? null).children.map((node) => node.sel)).toEqual(["#frame-node"]);
  for (const element of [section, required(shadow.querySelector("button")), required(nested.querySelector("p"))]) {
    expect(element.getAttribute("data-hash")).toMatch(/^-?[0-9a-f]+$/);
  }
});

it("produces stable MakeSkele hashes on repeat execution and refreshes changed text and attributes", async () => {
  fixture.body.innerHTML = '<p id="snapshot">Original</p>';
  const paragraph = required(fixture.querySelector("p"));
  const log = vi.spyOn(required(fixture.defaultView).console, "log").mockImplementation(() => undefined);
  const run = async () => {
    const count = skeletonReports(log).length;
    runBookmarklet(makeSkeleUrl);
    await expect.poll(() => skeletonReports(log).length).toBe(count + 1);
    return required(required(skeletonReports(log).at(-1) ?? null).nodes.at(0) ?? null);
  };
  const first = await run();
  const second = await run();
  expect(second.hash).toBe(first.hash);
  paragraph.textContent = "Changed text";
  const changed = await run();
  expect(changed.hash).not.toBe(first.hash);
  expect(required(changed.children.at(0) ?? null).hash).not.toBe(required(first.children.at(0) ?? null).hash);
  paragraph.setAttribute("title", "Changed attribute");
  const attributeChanged = await run();
  expect(attributeChanged.hash).not.toBe(changed.hash);
  expect(paragraph.getAttribute("data-hash")).toBe(required(attributeChanged.children.at(0) ?? null).hash);
});

it("runs bundled FocusStyleCheck across roots, reports real CSS changes, and restores page state on repeat runs", async () => {
  frame.style.width = "800px";
  frame.style.height = "600px";
  const rule = fixture.createElement("style");
  rule.textContent = "button, button:focus { outline: 0 solid transparent; } #styled:focus { outline: 5px solid rgb(1, 2, 3); }";
  fixture.head.appendChild(rule);
  const content = fixture.createElement("section");
  content.innerHTML =
    '<button id="styled">Styled</button><button id="plain">Plain</button><button disabled>Disabled</button><div style="height:1400px"></div>';
  fixture.body.replaceChildren(content);
  // Reattach the existing shadow and iframe roots to the isolated fixture document.
  const host = fixture.createElement("div");
  fixture.body.appendChild(host);
  shadow = host.attachShadow({ mode: "open" });
  shadow.innerHTML =
    '<style>button {outline:0 solid transparent} button:focus {outline-width:7px}</style><button id="shadow-style">Shadow</button>';
  const child = fixture.createElement("iframe");
  await loadFrame(child, fixture.body);
  nested = required(child.contentDocument);
  nested.body.innerHTML =
    '<style>button {outline:0 solid transparent} button:focus {outline-width:8px}</style><button id="frame-style">Frame</button>';
  const plain = required(fixture.querySelector<HTMLButtonElement>("#plain"));
  plain.focus({ preventScroll: true });
  const view = required(fixture.defaultView);
  view.scrollTo(0, 200);
  const beforeScroll = view.scrollY;
  const beforeMarkup = content.outerHTML;
  const info = vi.spyOn(view.console, "info").mockImplementation(() => undefined);
  const debug = vi.spyOn(view.console, "debug").mockImplementation(() => undefined);
  const warn = vi.spyOn(view.console, "warn").mockImplementation(() => undefined);
  const error = vi.spyOn(view.console, "error").mockImplementation(() => undefined);

  for (let cycle = 1; cycle <= 2; cycle++) {
    runBookmarklet(focusStyleUrl);
    await expect
      .poll(() => info.mock.calls.filter(([label]) => label === "Focus Style Check: complete").length, { timeout: 5000 })
      .toBe(cycle);
    expect(debug.mock.calls.map((call) => call[1] as unknown)).toEqual(
      expect.arrayContaining([fixture.querySelector("#styled"), shadow.querySelector("button"), nested.querySelector("button")]),
    );
    expect(debug.mock.calls).toContainEqual([
      "Focus Style Check: visible style difference",
      fixture.querySelector("#styled"),
      expect.arrayContaining([{ target: "element", property: "outline-width", unfocused: "0px", focused: "5px" }]),
    ]);
    expect(warn.mock.calls).toContainEqual(["Focus Style Check: focused but no visible style difference", [plain]]);
    expect(info.mock.calls.filter(([label]) => label === "Focus Style Check: complete").at(-1)?.[1]).toEqual({
      historyMutations: 0,
      visibleStyleDifferences: 3,
      noVisibleDifference: 1,
      couldNotFocus: 0,
      restorationFailures: 0,
    });
    expect(fixture.activeElement).toBe(plain);
    expect(view.scrollY).toBe(beforeScroll);
    expect(content.outerHTML).toBe(beforeMarkup);
    expect(error).not.toHaveBeenCalled();
  }
});

it("distinguishes failed focus from unchanged styles and restores history changed by page focus handlers", async () => {
  fixture.body.innerHTML =
    '<button id="prior">Prior</button><button id="refuses">Refuses focus</button><button id="mutator">Mutates state</button>';
  const rule = fixture.createElement("style");
  rule.textContent = "button, button:focus { outline: none; }";
  fixture.head.appendChild(rule);
  const view = required(fixture.defaultView);
  const prior = required(fixture.querySelector<HTMLButtonElement>("#prior"));
  const refuses = required(fixture.querySelector<HTMLButtonElement>("#refuses"));
  const mutator = required(fixture.querySelector<HTMLButtonElement>("#mutator"));
  refuses.addEventListener("focus", () => {
    view.requestAnimationFrame(() => {
      refuses.blur();
    });
  });
  mutator.addEventListener("focus", () => {
    view.history.replaceState({ changed: true }, "");
  });
  view.history.replaceState({ preserved: true }, "");
  prior.focus();
  const originalUrl = fixture.URL;
  const info = vi.spyOn(view.console, "info").mockImplementation(() => undefined);
  const warn = vi.spyOn(view.console, "warn").mockImplementation(() => undefined);
  const error = vi.spyOn(view.console, "error").mockImplementation(() => undefined);
  runBookmarklet(focusStyleUrl);
  await expect.poll(() => info.mock.calls.find(([label]) => label === "Focus Style Check: complete"), { timeout: 5000 }).toBeDefined();
  expect(info.mock.calls).toContainEqual(["Focus Style Check: could not focus", [expect.objectContaining({ element: refuses })]]);
  expect(warn.mock.calls).toContainEqual(["Focus Style Check: focused but no visible style difference", [prior, mutator]]);
  expect(info.mock.calls.find(([label]) => label === "Focus Style Check: complete")?.[1]).toEqual({
    historyMutations: 1,
    visibleStyleDifferences: 0,
    noVisibleDifference: 2,
    couldNotFocus: 1,
    restorationFailures: 0,
  });
  expect(error.mock.calls).toHaveLength(1);
  expect(error.mock.calls[0]?.[0]).toContain("page focus handlers changed history");
  expect(view.history.state).toEqual({ preserved: true });
  expect(fixture.URL).toBe(originalUrl);
  expect(fixture.activeElement).toBe(prior);
});

it("traces focus with bundled fcs, reports accessibility semantics, and preserves a page-owned SVG", async () => {
  fixture.body.innerHTML = `
    <svg id="rootSvg"><title>Page chart</title></svg>
    <button id="trace-first" style="position:fixed;left:20px;top:20px;width:60px;height:30px">First</button>
    <button id="trace-second" aria-label="Save changes" aria-describedby="trace-help" style="position:fixed;left:120px;top:80px;width:60px;height:30px">Save</button>
    <span id="trace-help">Saves the document</span>`;
  const before = fixture.body.innerHTML;
  const pageSvg = required(fixture.querySelector("#rootSvg"));
  const originalSvg = pageSvg.outerHTML;
  const first = required(fixture.querySelector<HTMLButtonElement>("#trace-first"));
  const second = required(fixture.querySelector<HTMLButtonElement>("#trace-second"));
  const log = vi.spyOn(required(fixture.defaultView).console, "log").mockImplementation(() => undefined);
  runBookmarklet(focusTraceUrl);
  await expect.poll(() => owned(fixture, "focus-trace").length).toBe(1);
  first.focus();
  second.focus();
  const line = required(fixture.querySelector('svg[data-a11y-playpen-tool="focus-trace"] line'));
  expect(["x1", "y1", "x2", "y2"].map((attr) => line.getAttribute(attr))).toEqual(["40", "30", "140", "90"]);
  expect(fixture.querySelectorAll('svg[data-a11y-playpen-tool="focus-trace"] polygon')).toHaveLength(1);
  await expect.poll(() => fixture.querySelector('div.bounding-rect[data-a11y-playpen-tool="focus-trace"]')).not.toBeNull();
  const box = required(fixture.querySelector('div.bounding-rect[data-a11y-playpen-tool="focus-trace"]'));
  expect(style(box).left).toBe("120px");
  expect(style(box).top).toBe("80px");
  expect(
    log.mock.calls.some(
      ([value]) =>
        typeof value === "string" &&
        value.includes("role: button") &&
        value.includes("name: Save changes") &&
        value.includes("description: Saves the document"),
    ),
  ).toBe(true);
  expect(pageSvg.outerHTML).toBe(originalSvg);

  runBookmarklet(focusTraceUrl);
  await expect.poll(() => owned(fixture, "focus-trace")).toHaveLength(0);
  log.mockClear();
  first.focus();
  await new Promise<void>((resolve) => {
    required(fixture.defaultView).setTimeout(resolve, 150);
  });
  expect(log).not.toHaveBeenCalled();
  expect(owned(fixture, "focus-trace")).toHaveLength(0);
  expect(fixture.body.innerHTML).toBe(before);
});

it("cancels a pending fcs focus check on teardown and starts a fresh trace on reactivation", async () => {
  fixture.body.innerHTML =
    '<button id="one" style="position:fixed;left:20px;top:20px">One</button><button id="two" style="position:fixed;left:100px;top:60px">Two</button>';
  const first = required(fixture.querySelector<HTMLButtonElement>("#one"));
  const second = required(fixture.querySelector<HTMLButtonElement>("#two"));
  const log = vi.spyOn(required(fixture.defaultView).console, "log").mockImplementation(() => undefined);
  runBookmarklet(focusTraceUrl);
  await expect.poll(() => owned(fixture, "focus-trace").length).toBe(1);
  first.focus();
  runBookmarklet(focusTraceUrl);
  await expect.poll(() => owned(fixture, "focus-trace")).toHaveLength(0);
  log.mockClear();
  await new Promise<void>((resolve) => {
    required(fixture.defaultView).setTimeout(resolve, 150);
  });
  expect(log).not.toHaveBeenCalled();
  expect(owned(fixture, "focus-trace")).toHaveLength(0);
  runBookmarklet(focusTraceUrl);
  await expect.poll(() => owned(fixture, "focus-trace").length).toBe(1);
  second.focus();
  expect(fixture.querySelector('svg[data-a11y-playpen-tool="focus-trace"]')).toBeNull();
  first.focus();
  expect(fixture.querySelectorAll('svg[data-a11y-playpen-tool="focus-trace"] line')).toHaveLength(1);
});

it("selects a shadow-root target with bundled HoverTest and logs its accessible name and description", async () => {
  shadow.innerHTML = '<span id="help">Opens account settings</span><button aria-label="Account" aria-describedby="help">Icon</button>';
  const target = required(shadow.querySelector<HTMLButtonElement>("button"));
  const before = shadow.innerHTML;
  const log = vi.spyOn(required(fixture.defaultView).console, "log").mockImplementation(() => undefined);
  let clicks = 0;
  target.addEventListener("click", () => {
    clicks++;
  });
  runBookmarklet(hoverTestUrl);
  await expect.poll(() => owned(fixture, "hover-test").length).toBe(1);
  target.click();
  expect(log.mock.calls).toEqual([
    ["target: ", target],
    ["name: ", "Account"],
    ["description ", "Opens account settings"],
  ]);
  expect(clicks).toBe(0);
  expect(owned(fixture, "hover-test")).toHaveLength(0);
  expect(shadow.innerHTML).toBe(before);
  target.click();
  expect(clicks).toBe(1);
  expect(log).toHaveBeenCalledTimes(3);
});

it("cancels HoverTest with Escape or a second invocation and permits a fresh selection", async () => {
  const target = required(fixture.querySelector<HTMLButtonElement>("button"));
  const log = vi.spyOn(required(fixture.defaultView).console, "log").mockImplementation(() => undefined);
  runBookmarklet(hoverTestUrl);
  await expect.poll(() => owned(fixture, "hover-test").length).toBe(1);
  fixture.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  expect(owned(fixture, "hover-test")).toHaveLength(0);
  target.click();
  expect(log).not.toHaveBeenCalled();
  runBookmarklet(hoverTestUrl);
  await expect.poll(() => owned(fixture, "hover-test").length).toBe(1);
  runBookmarklet(hoverTestUrl);
  await expect.poll(() => owned(fixture, "hover-test").length).toBe(0);
  target.click();
  expect(log).not.toHaveBeenCalled();
  runBookmarklet(hoverTestUrl);
  await expect.poll(() => owned(fixture, "hover-test").length).toBe(1);
  target.click();
  expect(log.mock.calls).toContainEqual(["name: ", "Focus target"]);
  expect(owned(fixture, "hover-test")).toHaveLength(0);
});

it("renders bundled ShowImageAlt labels and warnings in both overlays and its result list", async () => {
  frame.style.width = "800px";
  frame.style.height = "600px";
  fixture.body.innerHTML = `
    <img id="named-image" alt="Landscape" width="40" height="40" style="display:block">
    <img alt="" width="40" height="40" style="display:block">
    <img width="40" height="40" style="display:block">
    <div style="height:1200px"></div>
    <img id="mismatch-image" alt="Original" aria-label="Replacement" width="40" height="40" style="display:block">`;
  const before = fixture.body.innerHTML;
  const warn = vi.spyOn(required(fixture.defaultView).console, "warn").mockImplementation(() => undefined);
  runBookmarklet(imageAltUrl);
  const selector = '[data-a11y-playpen-tool="show-image-alt"][data-a11y-overlay-group="aria-show-image-alt"]';
  await expect.poll(() => fixture.querySelectorAll(selector).length).toBe(4);
  const warning = "WARN: accessible name does not match alt text\nAlt: Original\nAccessible Name: Replacement";
  const labels = ["Landscape", "[Presentational image]", "[Missing alt text]", warning];
  expect(Array.from(fixture.querySelectorAll<HTMLElement>(selector), (element) => element.innerText)).toEqual(labels);
  const panel = required(fixture.querySelector<HTMLElement>("#show-image-alt-display"));
  expect(Array.from(panel.querySelectorAll("li"), (item) => item.innerText)).toEqual(labels);
  expect(warn.mock.calls).toEqual([
    [
      [
        {
          msg: 'alt text "Original" does not match accessible name "Replacement" for ',
          el: fixture.querySelector("#mismatch-image"),
        },
      ],
    ],
  ]);
  expect(style(required(fixture.querySelectorAll(selector).item(2))).backgroundColor).toBe("rgba(255, 0, 0, 0.8)");
  expect(required(fixture.defaultView).scrollY).toBe(0);
  required(panel.querySelectorAll("li").item(3)).click();
  await expect.poll(() => required(fixture.defaultView).scrollY, { timeout: 3000 }).toBeGreaterThan(500);

  runBookmarklet(imageAltUrl);
  await expect.poll(() => owned(fixture, "show-image-alt")).toHaveLength(0);
  expect(fixture.body.innerHTML).toBe(before);
});

it("refreshes ShowImageAlt labels without duplicate overlays after toggle and reactivation", async () => {
  fixture.body.innerHTML = '<img alt="Before" width="40" height="40">';
  runBookmarklet(imageAltUrl);
  const labels = () =>
    Array.from(
      fixture.querySelectorAll<HTMLElement>('[data-a11y-playpen-tool="show-image-alt"][data-a11y-overlay-group]'),
      (element) => element.innerText,
    );
  await expect.poll(labels).toEqual(["Before"]);
  runBookmarklet(imageAltUrl);
  await expect.poll(() => owned(fixture, "show-image-alt")).toHaveLength(0);
  required(fixture.querySelector("img")).setAttribute("alt", "After");
  runBookmarklet(imageAltUrl);
  await expect.poll(labels).toEqual(["After"]);
  expect(fixture.querySelectorAll("#show-image-alt-display")).toHaveLength(1);
  expect(required(fixture.querySelector("#show-image-alt-display li")).textContent).toBe("After");
});

it("reports and highlights only duplicate nonempty IDs with bundled FindDuplicateIds", async () => {
  fixture.body.innerHTML =
    '<p id="repeat">First</p><p id="unique" style="outline:1px solid green">Unique</p><div id="repeat">Second</div><p id="">Empty one</p><p id="">Empty two</p><div id="odd:id">Third</div><span id="odd:id">Fourth</span>';
  const duplicates = Array.from(fixture.querySelectorAll('[id="repeat"],[id="odd:id"]'));
  const unique = required(fixture.querySelector("#unique"));
  const unchanged = unique.outerHTML;
  const report = vi.spyOn(required(fixture.defaultView).console, "dir").mockImplementation(() => undefined);
  runBookmarklet(findDuplicateIdsUrl);
  await expect.poll(() => report.mock.calls.length).toBe(1);
  expect(report.mock.calls).toEqual([[duplicates]]);
  for (const target of duplicates) {
    expect(style(target).outlineWidth).toBe("2px");
    expect(style(target).outlineColor).toBe("rgb(255, 165, 0)");
    expect(style(target).outlineOffset).toBe("2px");
    expect(style(target).borderTopColor).toBe("rgb(255, 0, 0)");
    expect(style(target).borderTopWidth).toBe("2px");
  }
  expect(unique.outerHTML).toBe(unchanged);
  for (const empty of fixture.querySelectorAll('[id=""]')) expect(empty.hasAttribute("style")).toBe(false);
  expect(duplicates.map((element) => element.id)).toEqual(["repeat", "repeat", "odd:id", "odd:id"]);
});

it("reports a clean page without edits and scans newly added duplicate IDs on repeat execution", async () => {
  fixture.body.innerHTML = '<p id="one">One</p><p id="two">Two</p>';
  const before = fixture.body.innerHTML;
  const report = vi.spyOn(required(fixture.defaultView).console, "dir").mockImplementation(() => undefined);
  runBookmarklet(findDuplicateIdsUrl);
  await expect.poll(() => report.mock.calls.length).toBe(1);
  expect(report.mock.calls).toEqual([[[]]]);
  expect(fixture.body.innerHTML).toBe(before);
  const duplicate = fixture.createElement("p");
  duplicate.id = "one";
  duplicate.textContent = "New duplicate";
  fixture.body.appendChild(duplicate);
  runBookmarklet(findDuplicateIdsUrl);
  await expect.poll(() => report.mock.calls.length).toBe(2);
  expect(report.mock.calls[1]).toEqual([Array.from(fixture.querySelectorAll('[id="one"]'))]);
  expect(style(duplicate).outlineWidth).toBe("2px");
  expect(required(fixture.querySelector("#two")).hasAttribute("style")).toBe(false);
});

it("forces focus outlines across roots, skips an inaccessible frame, and restores page styles on repeated toggles", async () => {
  shadow.innerHTML = '<button style="outline:1px dotted green">Shadow focus</button>';
  const targets = [
    required(fixture.querySelector("button")),
    required(shadow.querySelector("button")),
    required(nested.querySelector("button")),
  ];
  const before = targets.map((target) => {
    target.focus();
    const css = style(target);
    return [css.outlineWidth, css.outlineStyle, css.outlineColor, css.zIndex];
  });
  const markup = targets.map((target) => target.outerHTML);
  const blocked = fixture.createElement("iframe");
  blocked.setAttribute("sandbox", "");
  await loadFrame(blocked, fixture.body);
  const warn = vi.spyOn(required(fixture.defaultView).console, "warn").mockImplementation(() => undefined);
  const roots = [fixture, shadow, nested];
  for (let cycle = 0; cycle < 2; cycle++) {
    runBookmarklet(focusOutlineUrl);
    await expect.poll(() => roots.map((root) => owned(root, "force-focus-outline").length)).toEqual([1, 1, 1]);
    for (const target of targets) {
      target.focus();
      expect(style(target).outlineWidth).toBe("5px");
      expect(style(target).outlineStyle).toBe("solid");
      expect(style(target).outlineColor).toBe("rgb(255, 0, 119)");
      expect(style(target).zIndex).toBe("10000");
    }
    expect(warn.mock.calls.at(-1)?.[0]).toBe("Force Focus Outline skipped cross-origin iframes");
    runBookmarklet(focusOutlineUrl);
    await expect.poll(() => roots.map((root) => owned(root, "force-focus-outline").length)).toEqual([0, 0, 0]);
    expect(
      targets.map((target) => {
        target.focus();
        const css = style(target);
        return [css.outlineWidth, css.outlineStyle, css.outlineColor, css.zIndex];
      }),
    ).toEqual(before);
    expect(targets.map((target) => target.outerHTML)).toEqual(markup);
  }
});

it("reports images requiring alt review through the bundled ImageCheck URL without editing the page", async () => {
  fixture.body.replaceChildren();
  const alts = [
    null,
    "",
    "img123",
    "image of a tree",
    "picture of mountains",
    "photo of a lake",
    "photograph",
    "photography",
    "graphic",
    " alt text",
    "   ",
    "name=value",
    "Lake surrounded by mountains",
  ];
  const images = alts.map((alt) => {
    const image = fixture.createElement("img");
    if (alt !== null) image.setAttribute("alt", alt);
    fixture.body.appendChild(image);
    return image;
  });
  const before = fixture.body.innerHTML;
  const log = vi.spyOn(required(fixture.defaultView).console, "log").mockImplementation(() => undefined);
  runBookmarklet(imageCheckUrl);
  await expect.poll(() => log.mock.calls.length).toBe(2);
  expect(log.mock.calls).toEqual([["testValidAltAttributes"], [images.slice(0, -1)]]);
  expect(fixture.body.innerHTML).toBe(before);
});

it("rescans changed alt attributes with ImageCheck and reports an empty result on a clean page", async () => {
  fixture.body.innerHTML = '<img alt="photo of lake"><img alt="Mountain lake">';
  const image = required(fixture.querySelector("img"));
  const log = vi.spyOn(required(fixture.defaultView).console, "log").mockImplementation(() => undefined);
  runBookmarklet(imageCheckUrl);
  await expect.poll(() => log.mock.calls.length).toBe(2);
  expect(log.mock.calls[1]).toEqual([[image]]);
  image.setAttribute("alt", "Lake at sunset");
  const before = fixture.body.innerHTML;
  runBookmarklet(imageCheckUrl);
  await expect.poll(() => log.mock.calls.length).toBe(4);
  expect(log.mock.calls[3]).toEqual([[]]);
  expect(fixture.body.innerHTML).toBe(before);
});

it("measures the bundled TextObserver canary and reports a real resize after the page font size changes", async () => {
  fixture.body.innerHTML = '<button id="state">Page focus</button>';
  fixture.body.style.font = "10px monospace";
  const button = required(fixture.querySelector("button"));
  button.focus();
  const originalButton = button.outerHTML;
  const view = required(fixture.defaultView);
  const log = vi.spyOn(view.console, "log").mockImplementation(() => undefined);
  const dir = vi.spyOn(view.console, "dir").mockImplementation(() => undefined);
  runBookmarklet(textObserverUrl);
  await expect.poll(() => dir.mock.calls.length).toBeGreaterThan(0);
  const canary = required(fixture.querySelector<HTMLElement>("body > div"));
  expect(canary.textContent).toBe(Array.from({ length: 95 }, (_, index) => String.fromCharCode(index + 32)).join(""));
  expect(style(canary).visibility).toBe("hidden");
  expect(style(canary).position).toBe("absolute");
  const initial = dir.mock.calls.at(-1)?.[0] as ResizeObserverEntry;
  expect(initial.target).toBe(canary);
  expect(initial.contentRect.width).toBeGreaterThan(0);
  expect(initial.contentRect.height).toBeGreaterThan(0);
  expect(log.mock.calls.at(-1)).toEqual([initial.contentRect.width, initial.contentRect.height]);

  const count = dir.mock.calls.length;
  fixture.body.style.fontSize = "24px";
  await expect.poll(() => dir.mock.calls.length).toBeGreaterThan(count);
  const resized = dir.mock.calls.at(-1)?.[0] as ResizeObserverEntry;
  expect(resized.target).toBe(canary);
  expect(resized.contentRect.height).toBeGreaterThan(initial.contentRect.height);
  expect(log.mock.calls.at(-1)).toEqual([resized.contentRect.width, resized.contentRect.height]);
  expect(button.outerHTML).toBe(originalButton);
  expect(fixture.activeElement).toBe(button);
});

function axeReports(log: { mock: { calls: unknown[][] } }): AxeResults[] {
  return log.mock.calls
    .map(([value]) => value)
    .filter((value): value is AxeResults => typeof value === "object" && value !== null && "violations" in value && "passes" in value);
}

it("audits the page with bundled Axify, includes element references and contrast checks, and reflects fixes on rerun", async () => {
  frame.style.width = "360px";
  frame.style.height = "600px";
  fixture.documentElement.lang = "en";
  fixture.title = "Audit fixture";
  fixture.body.innerHTML =
    '<main><button id="unnamed"></button><img id="missing-alt" width="40" height="40"><img id="good-alt" alt="Landscape" width="40" height="40"><p id="contrast" style="color:#ccc;background:white;line-height:1.5;padding:10px">Low contrast text</p></main>';
  const button = required(fixture.querySelector("button"));
  const image = required(fixture.querySelector("#missing-alt"));
  const contrast = required(fixture.querySelector<HTMLElement>("#contrast"));
  const before = fixture.body.innerHTML;
  const log = vi.spyOn(required(fixture.defaultView).console, "log").mockImplementation(() => undefined);
  runBookmarklet(axifyUrl);
  await expect.poll(() => axeReports(log).length, { timeout: 10000 }).toBe(1);
  const first = required(axeReports(log).at(0) ?? null);
  expect(first.violations.map((violation) => violation.id)).toEqual(
    expect.arrayContaining(["button-name", "image-alt", "color-contrast"]),
  );
  expect(
    required(first.violations.find((violation) => violation.id === "button-name") ?? null).nodes.map((node) => node.element),
  ).toEqual([button]);
  expect(
    required(first.violations.find((violation) => violation.id === "image-alt") ?? null).nodes.map((node) => node.element),
  ).toEqual([image]);
  expect(
    required(first.violations.find((violation) => violation.id === "color-contrast") ?? null).nodes.map((node) => node.element),
  ).toContain(contrast);
  expect(fixture.body.innerHTML).toBe(before);
  button.textContent = "Save";
  image.setAttribute("alt", "Lake");
  contrast.style.color = "black";
  runBookmarklet(axifyUrl);
  await expect.poll(() => axeReports(log).length, { timeout: 10000 }).toBe(2);
  const second = required(axeReports(log).at(1) ?? null);
  expect(second.violations.map((violation) => violation.id)).not.toEqual(expect.arrayContaining(["button-name"]));
  expect(second.violations.some((violation) => ["button-name", "image-alt", "color-contrast"].includes(violation.id))).toBe(false);
  expect(second.passes.map((pass) => pass.id)).toEqual(expect.arrayContaining(["button-name", "image-alt", "color-contrast"]));
}, 15000);

it("audits only the selected subtree with bundled AxifyTargeted and permits cancellation and a fresh audit", async () => {
  fixture.body.innerHTML =
    '<section id="audit-target"><button id="inside"></button></section><img id="outside" width="40" height="40">';
  const selected = required(fixture.querySelector<HTMLElement>("#audit-target"));
  const button = required(fixture.querySelector<HTMLButtonElement>("#inside"));
  const before = fixture.body.innerHTML;
  const log = vi.spyOn(required(fixture.defaultView).console, "log").mockImplementation(() => undefined);
  let clicks = 0;
  selected.addEventListener("click", () => {
    clicks++;
  });
  runBookmarklet(axifyTargetedUrl);
  await expect.poll(() => owned(fixture, "axify-targeted").length).toBe(1);
  selected.click();
  expect(clicks).toBe(0);
  expect(owned(fixture, "axify-targeted")).toHaveLength(0);
  await expect.poll(() => axeReports(log).length, { timeout: 10000 }).toBe(1);
  expect(log.mock.calls).toContainEqual(["running on ", selected]);
  const first = required(axeReports(log).at(0) ?? null);
  expect(
    required(first.violations.find((violation) => violation.id === "button-name") ?? null).nodes.map((node) => node.element),
  ).toEqual([button]);
  expect(first.violations.some((violation) => violation.id === "image-alt")).toBe(false);
  expect(fixture.body.innerHTML).toBe(before);
  selected.click();
  expect(clicks).toBe(1);

  runBookmarklet(axifyTargetedUrl);
  await expect.poll(() => owned(fixture, "axify-targeted").length).toBe(1);
  fixture.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  expect(owned(fixture, "axify-targeted")).toHaveLength(0);
  selected.click();
  expect(clicks).toBe(2);
  expect(axeReports(log)).toHaveLength(1);
  runBookmarklet(axifyTargetedUrl);
  await expect.poll(() => owned(fixture, "axify-targeted").length).toBe(1);
  runBookmarklet(axifyTargetedUrl);
  await expect.poll(() => owned(fixture, "axify-targeted").length).toBe(0);
  button.textContent = "Save";
  runBookmarklet(axifyTargetedUrl);
  await expect.poll(() => owned(fixture, "axify-targeted").length).toBe(1);
  selected.click();
  await expect.poll(() => axeReports(log).length, { timeout: 10000 }).toBe(2);
  const second = required(axeReports(log).at(1) ?? null);
  expect(second.violations.some((violation) => violation.id === "button-name")).toBe(false);
  expect(second.passes.map((pass) => pass.id)).toContain("button-name");
  expect(owned(fixture, "axify-targeted")).toHaveLength(0);
}, 15000);

async function headingPanel(): Promise<Document> {
  const previous = fixture.querySelector("#a11y-bookmarklet iframe");
  runBookmarklet(headingsUrl);
  await expect
    .poll(() => {
      const current = fixture.querySelector("#a11y-bookmarklet iframe");
      return current !== null && current !== previous;
    })
    .toBe(true);
  await expect
    .poll(() => fixture.querySelector<HTMLIFrameElement>("#a11y-bookmarklet iframe")?.contentDocument?.querySelector("#headings"))
    .toBeTruthy();
  const panel = required(required(fixture.querySelector<HTMLIFrameElement>("#a11y-bookmarklet iframe")).contentDocument);
  await expect.poll(() => panel.querySelector("#headings")).toBeTruthy();
  return panel;
}

it("lists bundled ShowHeadings across roots, flags skipped levels, toggles hidden headings, and highlights results", async () => {
  const content = fixture.createElement("section");
  content.innerHTML =
    '<h1>Page title</h1><h3>Skipped level</h3><h2 hidden>Hidden heading</h2><div role="heading" aria-level="2" style="position:absolute;width:1px;height:1px;overflow:hidden">Screen reader heading</div>';
  fixture.body.appendChild(content);
  shadow.innerHTML = "<h2>Shadow heading</h2>";
  nested.body.innerHTML = "<h2>Frame heading</h2>";
  const before = content.outerHTML;
  const panel = await headingPanel();
  expect(Array.from(panel.querySelectorAll("#headings .text"), (element) => element.textContent)).toEqual([
    "Page title",
    "Skipped level",
    "Hidden heading",
    "Screen reader heading",
    "Shadow heading",
    "Frame heading",
  ]);
  const rows = panel.querySelectorAll<HTMLLIElement>("#headings li");
  expect(required(rows.item(1)).classList.contains("wrong-level")).toBe(true);
  expect(required(rows.item(2)).classList.contains("hidden")).toBe(true);
  expect(required(panel.defaultView).getComputedStyle(required(rows.item(2))).display).toBe("none");
  expect(required(panel.querySelector("#o-hidden-count")).textContent).toBe("1");
  expect(required(panel.querySelector("#o-visuallyhidden-count")).textContent).toBe("1");
  required(panel.querySelector<HTMLInputElement>("#o-hidden")).click();
  expect(required(panel.defaultView).getComputedStyle(required(rows.item(2))).display).not.toBe("none");
  required(panel.querySelector<HTMLInputElement>("#o-visuallyhidden")).click();
  expect(required(panel.querySelector("#result")).classList.contains("mark-visuallyhidden")).toBe(true);
  expect(required(rows.item(3)).classList.contains("visuallyhidden")).toBe(true);
  expect(required(rows.item(3)).querySelector("[data-level]")?.getAttribute("data-level")).toBe("2");

  required(panel.querySelector("#headings a")).dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
  await expect.poll(() => fixture.querySelector<HTMLElement>("#h1-a11y-highlighterelement")?.style.display).toBe("block");
  const highlight = required(fixture.querySelector<HTMLElement>("#h1-a11y-highlighterelement"));
  expect(highlight.style.width).toBe(String(required(content.querySelector("h1")).getBoundingClientRect().width + 20) + "px");
  required(panel.querySelector<HTMLButtonElement>('[data-action="close"]')).click();
  expect(fixture.querySelector("#a11y-bookmarklet")).toBeNull();
  expect(fixture.querySelector("#h1-a11y-highlighterelement")).toBeNull();
  expect(content.outerHTML).toBe(before);
});

it("refreshes ShowHeadings snapshots on rerun without duplicate panels", async () => {
  fixture.body.innerHTML = "<h1>Original</h1>";
  const first = await headingPanel();
  expect(first.querySelectorAll("#headings li")).toHaveLength(1);
  const added = fixture.createElement("h2");
  added.textContent = "Added later";
  fixture.body.appendChild(added);
  expect(first.querySelectorAll("#headings li")).toHaveLength(1);
  const refreshed = await headingPanel();
  expect(fixture.querySelectorAll("#a11y-bookmarklet")).toHaveLength(1);
  expect(Array.from(refreshed.querySelectorAll("#headings .text"), (element) => element.textContent)).toEqual([
    "Original",
    "Added later",
  ]);
  required(refreshed.querySelector<HTMLButtonElement>('[data-action="close"]')).click();
  expect(fixture.body.innerHTML).toBe("<h1>Original</h1><h2>Added later</h2>");
});

function retainMonitorRoots(): ShadowRoot[] {
  const roots: ShadowRoot[] = [];
  const prototype = required(fixture.defaultView).Element.prototype;
  const attach = required(Object.getOwnPropertyDescriptor(prototype, "attachShadow") ?? null).value as Element["attachShadow"];
  // Preserve the real closed root; retain only the reference returned to the bookmarklet.
  vi.spyOn(prototype, "attachShadow").mockImplementation(function (this: Element, options: ShadowRootInit) {
    const root = attach.call(this, options);
    if (this.id === "aria-live-monitor-host") roots.push(root);
    return root;
  });
  return roots;
}

function monitorButton(root: ParentNode, label: string): HTMLButtonElement {
  return required(Array.from(root.querySelectorAll("button")).find((button) => button.textContent === label) ?? null);
}

function monitorCheckbox(root: ParentNode, label: string): HTMLInputElement {
  return required(
    required(Array.from(root.querySelectorAll("label")).find((element) => element.textContent === label) ?? null).querySelector(
      "input",
    ),
  );
}

async function settleMonitor(): Promise<void> {
  await new Promise<void>((resolve) => {
    window.setTimeout(resolve, 80);
  });
}

it("observes bundled MonitorAriaLive messages across roots and reports busy suppression and dynamically added regions", async () => {
  const region = fixture.createElement("div");
  region.id = "top-live";
  region.setAttribute("aria-live", "polite");
  region.setAttribute("aria-atomic", "true");
  region.textContent = "Before";
  fixture.body.appendChild(region);
  shadow.innerHTML = '<div role="status">Shadow before</div>';
  nested.body.innerHTML = '<div role="status">Frame before</div>';
  const roots = retainMonitorRoots();
  runBookmarklet(monitorUrl);
  await expect.poll(() => roots.length).toBe(1);
  const panel = required(roots.at(0) ?? null);
  expect(panel.mode).toBe("closed");
  expect(required(fixture.querySelector("#aria-live-monitor-host")).shadowRoot).toBeNull();
  region.textContent = "Top updated";
  required(shadow.querySelector("div")).textContent = "Shadow updated";
  required(nested.querySelector("div")).textContent = "Frame updated";
  const messages = () => Array.from(panel.querySelectorAll(".alm-message"), (element) => element.textContent);
  await expect.poll(messages).toEqual(expect.arrayContaining(["Top updated", "Shadow updated", "Frame updated"]));
  expect(panel.querySelectorAll(".alm-entry")).toHaveLength(3);
  expect(panel.textContent).toContain("beforeBefore");
  expect(panel.textContent).toContain("afterTop updated");
  const selectors = Array.from(panel.querySelectorAll(".alm-sel"), (element) => element.textContent);
  expect(selectors.some((selector) => selector.includes("shadow-root("))).toBe(true);
  expect(selectors.some((selector) => selector.includes("iframe("))).toBe(true);
  region.setAttribute("aria-busy", "true");
  region.textContent = "Busy update";
  await expect.poll(() => panel.querySelector(".alm-suppressed .alm-message")?.textContent).toBe("Busy update");
  expect(panel.querySelector(".alm-suppressed-note")?.textContent).toContain("held by aria-busy");

  const lateHost = fixture.createElement("div");
  const lateShadow = lateHost.attachShadow({ mode: "open" });
  lateShadow.innerHTML = '<div role="status">Late region</div>';
  fixture.body.appendChild(lateHost);
  await settleMonitor();
  required(lateShadow.querySelector("div")).textContent = "Late updated";
  await expect.poll(messages).toContain("Late updated");
  const alert = fixture.createElement("div");
  alert.setAttribute("role", "alert");
  alert.textContent = "New alert";
  fixture.body.appendChild(alert);
  await expect.poll(() => panel.querySelector(".alm-assertive .alm-message")?.textContent).toBe("New alert");
  monitorButton(panel, "Clear").click();
  expect(panel.querySelectorAll(".alm-entry")).toHaveLength(0);
  runBookmarklet(monitorUrl);
  await expect.poll(() => fixture.querySelector("#aria-live-monitor-host")).toBeNull();
  region.textContent = "After teardown";
  await settleMonitor();
  expect(panel.querySelectorAll(".alm-entry")).toHaveLength(0);
});

it("controls MonitorAriaLive capture and filters, mutes and replays messages, and restores authored live attributes on Close", async () => {
  fixture.body.innerHTML = '<div id="live" aria-live="polite" aria-atomic="true">Initial</div>';
  const region = required(fixture.querySelector<HTMLElement>("#live"));
  const roots = retainMonitorRoots();
  runBookmarklet(monitorUrl);
  await expect.poll(() => roots.length).toBe(1);
  const panel = required(roots.at(0) ?? null);
  monitorButton(panel, "Pause capture").click();
  region.textContent = "Paused";
  await settleMonitor();
  expect(panel.querySelectorAll(".alm-entry")).toHaveLength(0);
  monitorButton(panel, "Resume capture").click();
  monitorCheckbox(panel, "polite").click();
  region.textContent = "Filtered";
  await settleMonitor();
  expect(panel.querySelectorAll(".alm-entry")).toHaveLength(0);
  monitorCheckbox(panel, "polite").click();
  region.textContent = "Captured";
  await expect.poll(() => panel.querySelector(".alm-message")?.textContent).toBe("Captured");
  const entry = required(panel.querySelector(".alm-entry"));
  monitorButton(entry, "Highlight").click();
  expect(required(panel.querySelector<HTMLElement>(".alm-highlight")).style.width).toBe(
    String(region.getBoundingClientRect().width) + "px",
  );
  monitorButton(entry, "Mute").click();
  expect(region.getAttribute("aria-live")).toBe("off");
  region.textContent = "Muted";
  await settleMonitor();
  expect(panel.querySelectorAll(".alm-entry")).toHaveLength(1);
  monitorButton(entry, "Unmute").click();
  expect(region.getAttribute("aria-live")).toBe("polite");
  region.textContent = "Replayed message";
  await expect.poll(() => panel.querySelector(".alm-message")?.textContent).toBe("Replayed message");
  const latest = required(panel.querySelector(".alm-entry"));
  monitorButton(latest, "Replay").click();
  await expect.poll(() => region.textContent).toBe("Replayed message");
  await expect.poll(() => panel.querySelectorAll(".alm-entry").length).toBeGreaterThan(2);
  monitorButton(latest, "Mute").click();
  monitorButton(panel, "Close").click();
  expect(fixture.querySelector("#aria-live-monitor-host")).toBeNull();
  expect(region.getAttribute("aria-live")).toBe("polite");
  runBookmarklet(monitorUrl);
  await expect.poll(() => roots.length).toBe(2);
  fixture.dispatchEvent(new KeyboardEvent("keyup", { key: "Escape", bubbles: true }));
  expect(fixture.querySelector("#aria-live-monitor-host")).toBeNull();
});

it("freezes and resumes page timers through MonitorAriaLive and removes freeze styles and hooks on teardown", async () => {
  fixture.body.innerHTML = '<div aria-live="polite" aria-atomic="true">Initial</div>';
  const region = required(fixture.querySelector("div"));
  const roots = retainMonitorRoots();
  runBookmarklet(monitorUrl);
  await expect.poll(() => roots.length).toBe(1);
  const panel = required(roots.at(0) ?? null);
  monitorCheckbox(panel, "pause page on announce").click();
  region.textContent = "Freeze now";
  await expect.poll(() => panel.querySelector<HTMLElement>(".alm-freezebar")?.hidden).toBe(false);
  let ran = false;
  const view = required(fixture.defaultView);
  view.setTimeout(() => {
    ran = true;
  }, 0);
  await settleMonitor();
  expect(ran).toBe(false);
  expect(fixture.head.textContent).toContain("animation-play-state:paused");
  monitorButton(panel, "Resume").click();
  await expect.poll(() => ran).toBe(true);
  expect(fixture.head.textContent).not.toContain("animation-play-state:paused");
  expect(required(panel.querySelector<HTMLElement>(".alm-freezebar")).hidden).toBe(true);
  monitorButton(panel, "Close").click();
  expect(fixture.querySelector("#aria-live-monitor-host")).toBeNull();
  let afterClose = false;
  view.setTimeout(() => {
    afterClose = true;
  }, 0);
  await expect.poll(() => afterClose).toBe(true);
});
