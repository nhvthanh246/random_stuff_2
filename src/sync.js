import { createClient } from "@supabase/supabase-js";
import { rebuildWrongList } from "./study.js";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
// Supabase consumes the callback URL during client initialization.
function hasLoginCallback() {
  const hash = new URLSearchParams(location.hash.slice(1));
  const query = new URLSearchParams(location.search);
  return ["access_token", "code", "error", "error_code", "error_description"].some(
    (name) => hash.has(name) || query.has(name),
  );
}
export const openedLoginLink = hasLoginCallback();
export const cloud = url && key ? createClient(url, key) : null;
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

async function cache(owner, update) {
  const db = await database;
  return new Promise((resolve, reject) => {
    const tx = db.transaction("workspaces", update ? "readwrite" : "readonly");
    const table = tx.objectStore("workspaces");
    const request = table.get(owner);
    let state, failure;
    request.onsuccess = () => {
      state = request.result || empty();
      if (update) {
        try {
          update(state);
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
        assign(state.data, k, theirs);
      else conflicts.add(k);
    }
  }
  state.conflicts = [...conflicts].filter((k) => !k.startsWith("wrong:"));
  if (!state.conflicts.length) rebuildWrongList(state.data);
  state.base = remote.documents;
  state.revision = remote.revision;
}

export class Workspace {
  constructor(owner = "guest") {
    this.owner = owner;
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
    this.apply(await cache(this.owner, (state) => fn(state.data)));
    if (this.owner !== "guest") this.status = "Chờ đồng bộ";
  }
  async resolve(useCloud) {
    this.apply(
      await cache(this.owner, (state) => {
        if (useCloud)
          for (const k of state.conflicts) assign(state.data, k, state.base[k]);
        rebuildWrongList(state.data);
        state.conflicts = [];
      }),
    );
  }
  async sync() {
    if (!cloud || this.owner === "guest") return;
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
        let state = await cache(this.owner);
        const table = cloud.from("study_workspaces");
        const { data: meta, error } = await table
          .select("revision")
          .eq("owner_id", this.owner)
          .maybeSingle();
        if (error) throw error;
        if ((meta?.revision || 0) !== state.revision) {
          const response = await cloud
            .from("study_workspaces")
            .select("revision,documents")
            .eq("owner_id", this.owner)
            .maybeSingle();
          if (response.error) throw response.error;
          state = await cache(this.owner, (s) =>
            merge(s, response.data || { revision: 0, documents: {} }),
          );
        }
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
        const saved = await cloud.rpc("save_study_changes", {
          expected_owner: this.owner,
          expected_revision: state.revision,
          ...diff,
        });
        if (saved.error) throw saved.error;
        if (saved.data) {
          this.apply(
            await cache(this.owner, (s) => {
              if (s.revision === state.revision) {
                s.revision = saved.data;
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
