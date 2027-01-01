// HTML 문서 안의 접은글을 앱이 대신 여닫는다. 문서 안의 스크립트는 돌지 않는다.

/** 누른 자리가 접은글 단추면 여닫고 true */
export function toggleFold(from: Element): boolean {
  // 티스토리 더보기
  const more = from.closest(".btn-toggle-moreless");
  const box = more?.closest('[data-ke-type="moreLess"]');
  const content = box?.querySelector<HTMLElement>(".moreless-content");
  if (more && box && content) {
    const open = toggle(content);
    const label = box.getAttribute(open ? "data-text-less" : "data-text-more");
    if (label) more.textContent = label;
    return true;
  }
  // onclick 으로 직접 만든 접기
  const button = from.closest("[onclick]");
  const code = button?.getAttribute("onclick") ?? "";
  if (!button || !/\bdisplay\b/.test(code)) return false;
  const targets = foldTargets(button, code);
  targets.forEach(toggle);
  return targets.length > 0;
}

/** 보이면 숨기고, 숨었으면 보인다. 보이게 됐으면 true */
function toggle(el: HTMLElement) {
  const shown = () => el.ownerDocument.defaultView!.getComputedStyle(el).display !== "none";
  if (shown()) {
    el.style.display = "none";
    return false;
  }
  el.style.display = "";
  if (!shown()) el.style.display = "block";
  return true;
}

const STEP = String.raw`\s*\.\s*(?:(?:parentNode|parentElement|nextSibling|nextElementSibling|previousSibling|previousElementSibling|firstChild|firstElementChild|lastChild|lastElementChild)\b|getElementsBy(?:TagName|ClassName)\(\s*['"][\w -]+['"]\s*\)\s*\[\s*\d+\s*\]|(?:children|childNodes)\s*\[\s*\d+\s*\])`;
const CHAIN = new RegExp(String.raw`(?:\bthis|\bdocument\s*\.\s*getElementById\(\s*['"][^'"]+['"]\s*\))(?:${STEP})*`, "g");

/**
 * onclick 코드를 실행하지 않고, 흔한 모양(this.nextSibling, document.getElementById('…') 등)만 읽어 여닫을 요소를 찾는다.
 * 단추 자신(this)은 글자만 바꾸는 경우가 많아 대상에서 뺀다.
 */
function foldTargets(button: Element, code: string): HTMLElement[] {
  const found = new Set<HTMLElement>();
  for (const [chain] of code.matchAll(CHAIN)) {
    const el = follow(button, chain);
    if (el && el !== button && "style" in el) found.add(el as HTMLElement);
  }
  return [...found];
}

function follow(button: Element, chain: string): Element | null {
  const id = /getElementById\(\s*['"]([^'"]+)['"]/.exec(chain);
  let node: Node | null = id ? button.ownerDocument.getElementById(id[1]) : button;
  for (const [step] of chain.matchAll(new RegExp(STEP, "g"))) {
    if (!node) return null;
    const el = node as Element;
    const name = /\w+/.exec(step)![0];
    const index = Number(/\[\s*(\d+)\s*\]$/.exec(step)?.[1]);
    const arg = /['"]([\w -]+)['"]/.exec(step)?.[1] ?? "";
    if (name === "getElementsByTagName") node = el.getElementsByTagName?.(arg)[index] ?? null;
    else if (name === "getElementsByClassName") node = el.getElementsByClassName?.(arg)[index] ?? null;
    else if (name === "children") node = el.children?.[index] ?? null;
    else if (name === "childNodes") node = el.childNodes[index] ?? null;
    else node = (el as unknown as Record<string, Node | null>)[name] ?? null;
  }
  // 줄바꿈을 넣어 다듬은 HTML 에서는 nextSibling 이 빈 글자일 수 있다. 그때는 그다음 요소로 본다.
  if (node?.nodeType === 3) {
    const back = /(?:previousSibling|lastChild)\s*$/.test(chain);
    while (node && node.nodeType !== 1) node = back ? node.previousSibling : node.nextSibling;
  }
  return node?.nodeType === 1 ? (node as Element) : null;
}
