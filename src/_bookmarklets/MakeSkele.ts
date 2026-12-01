import { collectSelectorRoots, findSelector, type SelectorRoot } from "../utils/finder";

const nonSemanticTags = ["SCRIPT", "HEAD", "STYLE"];

function strToHash(str?: string | null): number {
  return hashCode(str ?? "");
  if (!str || str === "") return 0;
  let hashString = 0;
  for (const character of str ?? "") {
    const charCode = character.charCodeAt(0);
    hashString = hashString << (5 - hashString);
    hashString += charCode;
    hashString |= hashString;
  }
  return hashString;
}
function hashCode(s: string): number {
  return s.split("").reduce((a, b) => ((a << 5) - a + b.charCodeAt(0)) | 0, 0);
}

interface HashData {
  attrHash?: number;
  childrenHash?: number;
  textHash?: number;
  sum?: number;
}

type LinkElement = Element;

// Each bookmarklet execution computes a fresh snapshot without caching on page elements.
const hashes = new WeakMap<Element, HashData>();
function hashData(element: Element): HashData {
  let data = hashes.get(element);
  if (data === undefined) {
    data = {};
    hashes.set(element, data);
  }
  return data;
}

function hashAttr(el: LinkElement): LinkElement {
  const data = hashData(el);
  if (typeof data.attrHash !== "undefined") {
    return el;
  }
  let hashStr = 0;

  for (const attrName of el.getAttributeNames()) {
    if (attrName === "data-hash") {
      continue;
    }
    const attr = el.getAttribute(attrName) ?? "";
    hashStr += strToHash(attrName + attr);
  }

  data.attrHash = hashStr;
  return el;
}

// class ElNode {
//     hash_data: Required<HashData>;
//     el: LinkElement;
//     children?: ElNode[];
//
//     constructor(el: LinkElement) {
//         this.el = el;
//         this.hash_data = hashNode(el).hash_data;
//
//     }
//
// }
interface NodeRep {
  tag: string;
  hash: string;
  hash_num?: number;
  textHash?: number;
  attrHash?: number;
  childrenHash?: number;
  children: NodeRep[];
  sel?: string;
  selectorContext?: SelectorRoot;
  selectorRoot?: "document" | "shadow-root";
}
function makeNodeRep(el: LinkElement): NodeRep {
  const data = hashData(el);
  const selector = findSelector(el);
  const rep: NodeRep = {
    tag: el.tagName,
    hash: data.sum?.toString(16) ?? "none",
    hash_num: data.sum,
    children: Array.from(el.children)
      .filter((x) => !nonSemanticTags.includes(x.tagName))
      .map((el) => hashNode(el)),
    attrHash: data.attrHash,
    childrenHash: data.childrenHash,
    textHash: data.textHash,
    sel: selector.supported ? selector.selector : undefined,
    selectorContext: selector.supported ? selector.root : undefined,
    selectorRoot: selector.supported ? selector.rootType : undefined,
  };
  return rep;
}
function hashNode(el: LinkElement): NodeRep {
  const data = hashData(el);
  if (typeof data.sum !== "undefined") {
    return makeNodeRep(el);
  }
  el = hashAttr(el);
  el = hashChildren(el);
  if (typeof data.attrHash === "undefined" || typeof data.childrenHash === "undefined" || typeof data.textHash === "undefined") {
    throw new Error(`hash_data is missing a value. This should not happen. ${JSON.stringify(data)}`);
  }
  data.sum = strToHash(el.tagName) + data.attrHash + data.childrenHash + data.textHash;
  // console.log(data.sum?.toString(16), el);
  el.setAttribute("data-hash", data.sum.toString(16));

  return makeNodeRep(el);
  // return el as LinkElement & { hash_data: Required<HashData> };
}

function hashChildren(el: LinkElement): LinkElement {
  const data = hashData(el);
  if (typeof data.childrenHash !== "undefined") {
    return el;
  }
  let textHash = 0;
  let childrenNodeHash = 0;
  const children = Array.from(el.childNodes);
  for (const child of children) {
    switch (child.nodeType) {
      case Node.TEXT_NODE:
        textHash += strToHash(child.textContent);
        break;
      case Node.ELEMENT_NODE:
        // nodeType works across same-origin iframe realms; instanceof Element does not.
        if (nonSemanticTags.includes((child as Element).tagName)) continue;
        childrenNodeHash += hashNode(child as Element).hash_num ?? 0;
        break;
      case Node.COMMENT_NODE:
        console.trace("skipping comment node");
        break;
      default:
        console.trace("skipping node type", child.nodeType);
        break;
    }
  }
  data.childrenHash = childrenNodeHash;
  data.textHash = textHash;

  return el;
}

function MakeSkele(root: Document): void {
  const roots = collectSelectorRoots(root);
  const nodes = roots.visited.flatMap((selectorRoot) => {
    if (selectorRoot.nodeType === Node.DOCUMENT_NODE) {
      // body is null for non-HTML (e.g. SVG/XML) iframe documents
      const body = (selectorRoot as Document).body as HTMLElement | null;
      return body ? [hashNode(body)] : [];
    }
    return Array.from(selectorRoot.children)
      .filter((child) => !nonSemanticTags.includes(child.tagName))
      .map((child) => hashNode(child));
  });
  console.log({ nodes, skippedRoots: roots.skipped });
}

MakeSkele(document);
