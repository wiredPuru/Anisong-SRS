const SVG = "http://www.w3.org/2000/svg";
const XHTML = "http://www.w3.org/1999/xhtml";
/** The picture is at least this wide, however small the window. */
const MIN_WIDTH = 1920;
const LEFT_OUT = "script, noscript, style, link, iframe, .score-pops, .display-buttons, .layout-toolbar";
// A drawing starts its animations over, which would catch the final scores before they have landed.
const STILL = "*, *::before, *::after { animation: none !important; transition: none !important; }";

function dataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function fetchDataUrl(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return dataUrl(await response.blob());
}

async function sheetText(sheet: CSSStyleSheet): Promise<string> {
  if (!sheet.href) return sheet.ownerNode?.textContent ?? "";
  return fetch(sheet.href).then((response) => (response.ok ? response.text() : "")).catch(() => "");
}

/** The web fonts on screen, written into the style itself: a drawing may not fetch anything. */
async function fontFaces(css: string): Promise<string[]> {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css.replace(/@import[^;]+;/g, ""));
  const bare = (family: string) => family.replace(/["']/g, "");
  const key = (family: string, weight: string, style: string, range: string) => [bare(family), weight || "400", style || "normal", range || "U+0-10FFFF"].join("|").toLowerCase();
  const inUse = new Set([...document.fonts].filter((face) => face.status === "loaded").map((face) => key(face.family, face.weight, face.style, face.unicodeRange)));
  const faces = [...sheet.cssRules].filter((rule): rule is CSSFontFaceRule => rule instanceof CSSFontFaceRule);
  return Promise.all(faces.map(async ({ style }) => {
    const [family, weight, slant, range] = ["font-family", "font-weight", "font-style", "unicode-range"].map((name) => style.getPropertyValue(name));
    const source = /url\(["']?(https?:[^"')]+)/.exec(style.getPropertyValue("src"))?.[1];
    if (!source || !inUse.has(key(family!, weight!, slant!, range!))) return "";
    const font = await fetchDataUrl(source).catch(() => null);
    return font ? `@font-face { font-family: "${bare(family!)}"; font-weight: ${weight || 400}; font-style: ${slant || "normal"}; src: url("${font}"); ${range ? `unicode-range: ${range};` : ""} }` : "";
  }));
}

function frameOf(element: HTMLVideoElement | HTMLCanvasElement): string | null {
  if (element instanceof HTMLCanvasElement) return element.width && element.height ? element.toDataURL() : null;
  if (element.readyState < 2 || !element.videoWidth) return null;
  const canvas = document.createElement("canvas");
  canvas.width = element.videoWidth;
  canvas.height = element.videoHeight;
  canvas.getContext("2d")!.drawImage(element, 0, 0);
  return canvas.toDataURL("image/jpeg", 0.92);
}

/** A copy of the page with each picture, canvas and video frame written into it. */
async function stillBody(): Promise<HTMLElement> {
  const live = [...document.body.querySelectorAll<HTMLElement>("img, video, canvas")];
  const body = document.body.cloneNode(true) as HTMLElement;
  const copies = [...body.querySelectorAll<HTMLElement>("img, video, canvas")];
  await Promise.all(copies.map(async (copy, i) => {
    const element = live[i]!;
    const source = element instanceof HTMLImageElement
      ? await fetchDataUrl(element.currentSrc || element.src).catch(() => null)
      : frameOf(element as HTMLVideoElement | HTMLCanvasElement);
    if (!source) return copy.remove();
    const still = document.createElement("img");
    for (const { name, value } of copy.attributes) if (!["src", "srcset", "sizes", "loading"].includes(name)) still.setAttribute(name, value);
    still.src = source;
    copy.replaceWith(still);
  }));
  for (const element of body.querySelectorAll(LEFT_OUT)) element.remove();
  return body;
}

/**
 * A PNG of this page as it looks now. The browser's own screen capture asks for
 * permission on every use, so the page is drawn again from a copy of itself.
 */
export async function takeDisplayShot(): Promise<Blob> {
  const { innerWidth: width, innerHeight: height } = window;
  const root = document.documentElement;
  const [body, sheets] = await Promise.all([stillBody(), Promise.all([...document.styleSheets].map(sheetText))]);
  const fonts = (await Promise.all(sheets.map(fontFaces))).flat();

  const svg = document.createElementNS(SVG, "svg");
  // The page's colours hang off :root, which here is the drawing itself.
  for (const { name, value } of root.attributes) if (name === "class" || name.startsWith("data-")) svg.setAttribute(name, value);
  // Lets a page show what it otherwise takes turns with.
  svg.setAttribute("data-shot", "");
  svg.setAttribute("width", String(width));
  svg.setAttribute("height", String(height));
  svg.setAttribute("style", `font-size: ${getComputedStyle(root).fontSize}`);
  const style = document.createElementNS(XHTML, "style");
  style.textContent = [...sheets, ...fonts, STILL].join("\n");
  const holder = document.createElementNS(SVG, "foreignObject");
  holder.setAttribute("width", "100%");
  holder.setAttribute("height", "100%");
  holder.append(style, body);
  svg.append(holder);

  const drawing = new Image();
  drawing.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
  await drawing.decode();
  const scale = Math.min(3, Math.max(window.devicePixelRatio, MIN_WIDTH / width));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = getComputedStyle(document.body).backgroundColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(drawing, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("No picture came out"))), "image/png"));
}
