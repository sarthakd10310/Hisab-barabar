const iconNames = new Set([
  "home", "groups", "spending", "goals", "settings", "add", "trip", "people",
  "settlement", "receipt", "chart", "budget", "trend", "mic", "close", "trash",
  "download", "upload", "sms", "check",
]);

export function createIcon(name, className = "icon") {
  if (!iconNames.has(name)) throw new Error(`Unknown Hisab Barabar icon: ${name}`);
  const namespace = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(namespace, "svg");
  svg.setAttribute("class", className);
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS(namespace, "use");
  use.setAttribute("href", new URL(`./icons.svg#${name}`, import.meta.url).href);
  svg.append(use);
  return svg;
}
