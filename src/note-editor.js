import Quill, { Delta } from "quill/core.js";
import Bold from "quill/formats/bold.js";
import Italic from "quill/formats/italic.js";
import Underline from "quill/formats/underline.js";
import List from "quill/formats/list.js";
import katex from "katex";
import "quill/dist/quill.core.css";
import "katex/dist/katex.min.css";
import { noteContent } from "./annotations.js";

const mathOptions = { trust: false, maxExpand: 500, maxSize: 20 };
class Formula extends Quill.import("blots/embed") {
  static blotName = "formula";
  static tagName = "span";
  static className = "ql-formula";
  static create(value) {
    const node = super.create();
    const tex = typeof value === "string" ? value : "";
    node.dataset.value = tex;
    node.title = tex;
    katex.render(tex, node, { ...mathOptions, throwOnError: false });
    return node;
  }
  static value(node) { return node.dataset.value; }
}
Quill.register({ "formats/bold": Bold, "formats/italic": Italic, "formats/underline": Underline, "formats/list": List, "formats/formula": Formula });

export const noteForm = `<p class="note-prompt"></p>
  <div class="note-toolbar" role="group" aria-label="Định dạng ghi chú">
    <button type="button" data-format="bold" title="Đậm (Ctrl+B)" aria-label="Đậm"><b>B</b></button>
    <button type="button" data-format="italic" title="Nghiêng (Ctrl+I)" aria-label="Nghiêng"><i>I</i></button>
    <button type="button" data-format="underline" title="Gạch chân (Ctrl+U)" aria-label="Gạch chân"><u>U</u></button>
    <button type="button" data-format="list" data-value="bullet" title="Danh sách gạch đầu dòng" aria-label="Danh sách gạch đầu dòng">• ☰</button>
    <button type="button" data-format="list" data-value="ordered" title="Danh sách đánh số" aria-label="Danh sách đánh số">1. ☰</button>
    <button type="button" class="add-formula" aria-expanded="false">ƒx Công thức</button>
  </div>
  <div class="note-document"></div>
  <form class="note-math" hidden>
    <label class="field">Công thức LaTeX<input name="tex" autocomplete="off" spellcheck="false" placeholder="\\frac{a}{b}"></label>
    <div class="math-preview" aria-label="Xem trước công thức"></div>
    <div class="buttons"><button type="submit">Chèn công thức</button><button type="button" class="cancel-math">Hủy</button></div>
  </form>
  <p class="note-status" role="status"></p>
  <div class="buttons note-footer"><button type="button" class="load-note" hidden>Dùng bản mới</button>
    <button type="button" class="primary save-note">Lưu ghi chú</button></div>`;

export function mountNoteEditor(dialog, prompt, initial, persist) {
  const find = (selector) => dialog.querySelector(selector);
  find(".note-prompt").textContent = prompt;
  const editor = new Quill(find(".note-document"), {
    formats: ["bold", "italic", "underline", "list", "formula"],
    placeholder: "Viết ghi chú cho câu này…",
  });
  editor.root.setAttribute("role", "textbox");
  editor.root.setAttribute("aria-label", "Nội dung ghi chú");
  editor.root.setAttribute("aria-multiline", "true");
  let expected = noteContent(initial);
  editor.setContents(new Delta(expected), "silent");
  editor.history.clear();
  editor.setSelection(0, 0, "silent");
  const toolbar = find(".note-toolbar"), math = find(".note-math"), input = math.elements.tex;
  const formulaButton = find(".add-formula"), save = find(".save-note"), reload = find(".load-note");
  const status = find(".note-status");
  let selection = { index: 0, length: 0 }, mathRange;

  function updateToolbar() {
    const values = editor.getFormat(selection.index, selection.length);
    for (const button of toolbar.querySelectorAll("[data-format]")) {
      const value = button.dataset.value || true;
      button.setAttribute("aria-pressed", String(values[button.dataset.format] === value));
    }
  }
  editor.on("editor-change", () => {
    const range = editor.getSelection();
    if (range) selection = range;
    updateToolbar();
  });
  updateToolbar();
  toolbar.addEventListener("mousedown", (event) => event.preventDefault());
  toolbar.addEventListener("click", (event) => {
    const button = event.target.closest("[data-format]");
    if (!button) return;
    editor.setSelection(selection.index, selection.length, "silent");
    editor.format(button.dataset.format, button.getAttribute("aria-pressed") === "true" ? false : button.dataset.value || true, "user");
    updateToolbar();
  });

  function preview() {
    const output = find(".math-preview");
    const value = input.value.trim();
    const submit = math.querySelector('[type="submit"]');
    submit.disabled = true;
    output.replaceChildren();
    if (!value) return;
    try {
      katex.render(value, output, { ...mathOptions, throwOnError: true });
      submit.disabled = false;
    } catch {
      output.textContent = "Công thức chưa hợp lệ. Kiểm tra lại cú pháp LaTeX.";
    }
  }
  function openMath(range) {
    mathRange = range;
    const formula = range.length === 1 && editor.getContents(range.index, 1).ops[0]?.insert?.formula;
    editor.disable();
    toolbar.querySelectorAll("[data-format]").forEach((button) => { button.disabled = true; });
    input.value = formula || editor.getText(range.index, range.length);
    math.querySelector('[type="submit"]').textContent = formula ? "Cập nhật công thức" : "Chèn công thức";
    math.hidden = false;
    formulaButton.setAttribute("aria-expanded", "true");
    save.disabled = true;
    preview();
    input.focus();
  }
  function closeMath() {
    editor.enable();
    toolbar.querySelectorAll("[data-format]").forEach((button) => { button.disabled = false; });
    math.hidden = true;
    formulaButton.setAttribute("aria-expanded", "false");
    save.disabled = false;
  }
  formulaButton.addEventListener("click", () => {
    if (!math.hidden) { input.focus(); return; }
    openMath(selection);
  });
  editor.root.addEventListener("click", (event) => {
    const node = event.target.closest(".ql-formula");
    if (node) openMath({ index: editor.getIndex(Quill.find(node)), length: 1 });
  });
  input.addEventListener("input", preview);
  find(".cancel-math").addEventListener("click", () => {
    closeMath();
    editor.setSelection(mathRange.index, mathRange.length, "user");
  });
  math.addEventListener("submit", (event) => {
    event.preventDefault();
    if (math.querySelector('[type="submit"]').disabled) return;
    closeMath();
    editor.updateContents(new Delta().retain(mathRange.index).delete(mathRange.length).insert({ formula: input.value.trim() }), "user");
    editor.setSelection(mathRange.index + 1, 0, "user");
  });
  reload.addEventListener("click", () => {
    editor.setContents(new Delta(expected), "silent");
    editor.history.clear();
    editor.setSelection(0, 0, "user");
    reload.hidden = true;
    save.textContent = "Lưu ghi chú";
    status.textContent = "Đã mở bản mới.";
  });
  save.addEventListener("click", async () => {
    if (save.disabled) return;
    save.disabled = true;
    editor.disable();
    toolbar.inert = true;
    try {
      const result = await persist(expected, editor.getContents().ops);
      if (result?.changed) {
        expected = result.changed;
        status.textContent = "Ghi chú đã thay đổi trên thiết bị khác. Chọn bản bạn muốn giữ.";
        reload.hidden = false;
        save.textContent = "Lưu bản đang viết";
      }
    } catch (error) {
      status.textContent = error.message || "Chưa lưu được ghi chú.";
    } finally {
      editor.enable();
      toolbar.inert = false;
      save.disabled = false;
    }
  });
}
