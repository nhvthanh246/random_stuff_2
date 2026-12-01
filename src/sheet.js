import { strFromU8, unzipSync } from "fflate";

const sheetId = "1YFg_ZY1uqPjKds_6slPWhVf3ynVyNeONOldQZyYQsRo";
const cacheKey = "sheet-catalog-v1:" + sheetId;
const tableNS = "urn:oasis:names:tc:opendocument:xmlns:table:1.0";
const textNS = "urn:oasis:names:tc:opendocument:xmlns:text:1.0";
const linkNS = "http://www.w3.org/1999/xlink";
export const refreshInterval = 60_000;

function driveFile(href) {
  let url;
  try { url = new URL(href); } catch { return; }
  if (url.protocol !== "https:") return;
  let id;
  if (url.hostname === "docs.google.com") id = url.pathname.match(/^\/document\/(?:u\/\d+\/)?d\/([\w-]+)(?:\/|$)/)?.[1];
  if (url.hostname === "drive.google.com") {
    id = url.pathname.match(/^\/file\/d\/([\w-]+)(?:\/|$)/)?.[1];
    if (!id && ["/open", "/uc"].includes(url.pathname)) id = url.searchParams.get("id");
  }
  if (!id || !/^[\w-]+$/.test(id)) return;
  return { driveId: id, resourceKey: url.searchParams.get("resourcekey") || "" };
}

export function sourceUrl(entry, download = false) {
  const url = new URL("https://docs.google.com/document/d/" + encodeURIComponent(entry.driveId) + (download ? "/export" : "/edit"));
  if (download) url.searchParams.set("format", "docx");
  if (entry.resourceKey) url.searchParams.set("resourcekey", entry.resourceKey);
  return url.href;
}

export function parseSheet(buffer) {
  const xml = unzipSync(new Uint8Array(buffer), { filter: (file) => file.name === "content.xml" })["content.xml"];
  if (!xml) throw new Error("Google chưa trả về bảng tính.");
  const doc = new DOMParser().parseFromString(strFromU8(xml), "application/xml");
  if (doc.querySelector("parsererror") || !doc.getElementsByTagNameNS(tableNS, "table").length)
    throw new Error("Chưa đọc được các tab trong Google Sheets.");
  const files = new Map();
  for (const tab of doc.getElementsByTagNameNS(tableNS, "table")) {
    if (tab.getAttributeNS(tableNS, "display") === "false") continue;
    const subject = tab.getAttributeNS(tableNS, "name")?.trim() || "Chung";
    for (const line of tab.getElementsByTagNameNS(textNS, "p")) {
      const anchors = Array.from(line.getElementsByTagNameNS(textNS, "a"));
      const links = anchors.map((a) => [a.getAttributeNS(linkNS, "href"), a.textContent.trim()]);
      if (!links.length) {
        for (const m of line.textContent.matchAll(/https:\/\/[^\s<>"']+/g)) links.push([m[0], ""]);
      }
      for (const [href, name] of links) {
        const file = driveFile(href);
        if (!file || files.has(file.driveId)) continue;
        const fileName = name && !/^https?:\/\//i.test(name) ? name : "";
        if (/\.(pdf|xlsx?|pptx?|png|jpe?g|zip)$/i.test(fileName)) continue;
        files.set(file.driveId, {
          ...file, id: "sheet-" + file.driveId, sourceSubject: subject, fileName,
          title: fileName.replace(/\.docx$/i, "").replace(/_/g, " ") || "Đề Google Drive · " + file.driveId.slice(-8),
        });
      }
    }
  }
  return [...files.values()];
}

export function savedCatalog() {
  try {
    const entries = JSON.parse(localStorage.getItem(cacheKey));
    if (Array.isArray(entries)) return entries.filter((e) => e && typeof e.driveId === "string" &&
      /^[\w-]+$/.test(e.driveId) && e.id === "sheet-" + e.driveId && typeof e.sourceSubject === "string" && typeof e.title === "string");
  } catch {
    // Use the network when storage is unavailable.
  }
  return [];
}

export async function fetchCatalog() {
  const response = await fetch("https://docs.google.com/spreadsheets/d/" + sheetId + "/export?format=ods", {
    credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store", signal: AbortSignal.timeout(25_000),
  });
  if (!response.ok) throw new Error("Chưa tải được Google Sheets.");
  const entries = parseSheet(await response.arrayBuffer());
  try { localStorage.setItem(cacheKey, JSON.stringify(entries)); } catch {
    // The current tab can still use the in-memory catalog.
  }
  return entries;
}

export async function fetchWord(entry, signal) {
  try {
    const res = await fetch(sourceUrl(entry, true), { credentials: "omit", referrerPolicy: "no-referrer", signal });
    if (res.ok) {
      const buffer = await res.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      if (bytes[0] === 0x50 && bytes[1] === 0x4b) return buffer;
    }
  } catch (error) { if (signal.aborted) throw error; }
  throw new Error("Chưa tải được tệp Word. Hãy kiểm tra kết nối và quyền xem của tệp trên Google Drive.");
}
