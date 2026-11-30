import { createClient } from "@supabase/supabase-js";
import { rebuildWrongList } from "./study.js";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const cloud = url && key ? createClient(url, key, { accessToken: async () => null }) : null;
let legacyClient;
export async function legacyOwner() {
  if (!cloud) return null;
  legacyClient ??= createClient(url, key, { auth: { detectSessionInUrl: false } });
  const { data, error } = await legacyClient.auth.getSession();
  if (error) throw new Error("Chưa kiểm tra được tài khoản cũ. Hãy kiểm tra kết nối và tải lại trang.");
  return data.session?.user.id ?? null;
}
const database = new Promise((resolve, reject) => {
  const request = indexedDB.open("so-on-tap", 1);
  request.onupgradeneeded = () =>
    request.result.createObjectStore("workspaces");
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

function empty() {
  return { base: {}, data: {}, revision: 0, conflicts: [] };
}

async function cache(owner, update, initial = empty) {
  const db = await database;
  return new Promise((resolve, reject) => {
    const tx = db.transaction("workspaces", update ? "readwrite" : "readonly");
    const table = tx.objectStore("workspaces");
    const request = table.get(owner);
    let state, failure;
    request.onsuccess = () => {
      state = request.result || initial();
      if (update) {
        try {
          update(state, table);
          table.put(state, owner);
        } catch (error) {
          failure = error;
          tx.abort();
        }
      }
    };
    tx.oncomplete = () => resolve(state);
    tx.onabort = tx.onerror = () =>
      reject(failure || tx.error || new Error("Không lưu được trên thiết bị."));
  });
}

// Keep a first-time creation retryable even after a lost response or reload.
const access = (update) => cache("link-access:" + url, update, () => ({}));
export const currentLink = async () => (await access()).active;

async function rpc(name, args, client = cloud) {
  if (!client) throw new Error("Cần cấu hình Supabase để dùng link đồng bộ.");
  const { data, error } = await client.rpc(name, args);
  if (error?.code === "PGRST202")
    throw new Error("Cần chạy migration 002_permanent_sync_links.sql trong Supabase để bật link đồng bộ.");
  if (error) throw new Error("Chưa kết nối được tài khoản. Hãy kiểm tra kết nối và thử lại.");
  return data;
}

async function readLink(token, revision) {
  const data = await rpc("read_study_link", { link_token: token, known_revision: revision });
  if (!data) throw new Error("Link đồng bộ không hợp lệ. Hãy sao chép lại toàn bộ link.");
  return data;
}

export async function openLink(token) {
  if (!/^[a-f0-9]{64}$/.test(token)) throw new Error("Link đồng bộ không hợp lệ. Hãy sao chép lại toàn bộ link.");
  const remote = await readLink(token, null);
  const link = { owner: remote.owner, token };
  await cache(link.owner, (s) => {
    if (remote.revision > s.revision) merge(s, remote);
  });
  await access((s) => { s.active = link; });
  return link;
}

export async function createLink(previousOwner) {
  const pendingKey = previousOwner || "guest";
  const meta = await access((s) => {
    if (s.active || s.pending?.owner === pendingKey) return;
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    s.pending = { owner: pendingKey, token: Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("") };
  });
  if (meta.active) return meta.active;
  const link = await rpc("create_study_link", {
    candidate: meta.pending.token, legacy_owner: previousOwner,
  }, previousOwner ? legacyClient : cloud);
  await access((s, table) => {
    s.active = link;
    delete s.pending;
    if (previousOwner) return;
    // Transfer local work and remember its account in one IndexedDB transaction.
    const guest = table.get("guest");
    const account = table.get(link.owner);
    account.onsuccess = () => {
      if (!guest.result) return;
      const target = account.result || empty();
      copyMissing(target.data, guest.result.data);
      for (const [k, v] of Object.entries(guest.result.data))
        if (same(v, target.data[k])) delete guest.result.data[k];
      table.put(target, link.owner);
      table.put(guest.result, "guest");
    };
  });
  return link;
}

function copyMissing(data, source) {
  for (const [k, v] of Object.entries(source))
    if (!Object.hasOwn(data, k)) data[k] = v;
  rebuildWrongList(data);
}

// PostgreSQL jsonb may reorder object properties.
function same(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((k) => Object.hasOwn(b, k) && same(a[k], b[k]))
  );
}

function assign(data, key, value) {
  if (value === undefined) delete data[key];
  else data[key] = value;
}

function delta(base, data) {
  const changes = {},
    removed = [];
  for (const k of new Set([...Object.keys(base), ...Object.keys(data)])) {
    if (!same(base[k], data[k])) {
      if (data[k] === undefined) removed.push(k);
      else changes[k] = data[k];
    }
  }
  return { changes, removed };
}

function merge(state, remote) {
  const keys = new Set([
    ...Object.keys(state.base),
    ...Object.keys(remote.documents),
    ...Object.keys(state.data),
  ]);
  const conflicts = new Set(state.conflicts);
  for (const k of keys) {
    const local = state.data[k],
      theirs = remote.documents[k];
    if (same(local, theirs)) conflicts.delete(k);
    else if (!same(state.base[k], theirs)) {
      if (same(state.base[k], local) && !conflicts.has(k))
        assign(state.data, k, structuredClone(theirs));
      else conflicts.add(k);
    }
  }
  state.conflicts = [...conflicts].filter((k) => !k.startsWith("wrong:"));
  if (!state.conflicts.length) rebuildWrongList(state.data);
  state.base = remote.documents;
  state.revision = remote.revision;
}

export class Workspace {
  constructor(owner = "guest", token = null) {
    this.owner = owner;
    this.token = token;
    this.data = {};
    this.conflicts = [];
    this.status = owner === "guest" ? "Đã lưu trên thiết bị" : "Đang kết nối";
  }
  apply(state) {
    this.data = state.data;
    this.conflicts = state.conflicts;
  }
  async load() {
    this.apply(await cache(this.owner));
  }
  async edit(fn) {
    this.apply(await cache(this.owner, (state) => {
      // Older IndexedDB records can share nested objects between the last
      // server snapshot and editable data. Preserve the baseline on upgrade.
      if (!state.independentBase) {
        state.base = structuredClone(state.base);
        state.independentBase = true;
      }
      fn(state.data);
    }));
    if (this.owner !== "guest") this.status = "Chờ đồng bộ";
  }
  async copyFrom(guest) {
    await this.edit((data) => copyMissing(data, guest.data));
  }
  async resolve(useCloud) {
    this.apply(
      await cache(this.owner, (state) => {
        if (useCloud)
          for (const k of state.conflicts) assign(state.data, k, structuredClone(state.base[k]));
        rebuildWrongList(state.data);
        state.conflicts = [];
      }),
    );
  }
  async sync() {
    if (!cloud || !this.token) return;
    if (this.running) return this.running;
    this.running = this.exchange()
      .catch((error) => {
        this.status =
          "Đồng bộ chưa xong · " + (error.message || "Kiểm tra kết nối");
      })
      .finally(() => {
        this.running = null;
      });
    return this.running;
  }
  async exchange() {
    // Serialize exchanges between tabs. Local edits still commit immediately.
    const run = async () => {
      for (let retry = 0; retry < 4; retry++) {
        const snapshot = await cache(this.owner);
        const remote = await readLink(this.token, snapshot.revision);
        const state = await cache(this.owner, remote.documents ? (s) => {
          if (remote.revision > s.revision) merge(s, remote);
        } : undefined);
        this.apply(state);
        if (state.conflicts.length) {
          this.status = "Cần chọn bản thay đổi";
          return;
        }
        const diff = delta(state.base, state.data);
        if (!Object.keys(diff.changes).length && !diff.removed.length) {
          this.status = "Đã đồng bộ";
          return;
        }
        const revision = await rpc("save_study_link", {
          link_token: this.token,
          expected_revision: state.revision,
          ...diff,
        });
        if (revision) {
          this.apply(
            await cache(this.owner, (s) => {
              if (s.revision === state.revision) {
                s.revision = revision;
                s.base = state.data;
              }
            }),
          );
        }
      }
      this.status = "Chờ đồng bộ";
    };
    return navigator.locks
      ? navigator.locks.request("sync-" + this.owner, run)
      : run();
  }
}
