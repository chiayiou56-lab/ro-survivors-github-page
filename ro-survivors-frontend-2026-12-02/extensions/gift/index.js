import { applyGift, decodeGift, isKnownGift, openGames, playingLock, readCharacters } from "./gift.js";

function make(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function createDialog() {
  const code = make("textarea", { rows: 4, autocomplete: "off", spellcheck: false, placeholder: "貼上 ROGIFT 開頭的禮包碼" });
  const who = make("select");
  const note = make("p", { className: "gift-note" });
  note.setAttribute("role", "status");
  const submit = make("button", { type: "button", className: "ro-btn primary", textContent: "領取" });
  const close = make("button", { type: "button", className: "ro-btn", textContent: "關閉" });
  const box = make("dialog", { id: "ro-gift", lang: "zh-Hant" },
    make("h2", { textContent: "輸入禮包碼" }),
    make("label", {}, "禮包碼", code), make("label", {}, "領取角色", who), note,
    make("div", { className: "gift-actions" }, close, submit));
  // 遊戲的快捷鍵不應在輸入時觸發。
  box.addEventListener("keydown", event => event.stopPropagation());
  close.onclick = () => box.close();

  function fail(message) { note.className = "gift-note bad"; note.textContent = message; }
  // 禮包指定了角色時，自動選好那一位。
  code.oninput = () => {
    note.textContent = "";
    try {
      const { to } = decodeGift(code.value);
      const match = to && [...who.options].find(option => option.dataset.name === to);
      if (match) who.value = match.value;
      else if (to) fail(`這份禮包只能給「${to}」，這個瀏覽器沒有這個角色`);
    } catch { /* 還沒貼完整，按領取時再提示。 */ }
  };
  submit.onclick = async () => {
    submit.disabled = true;
    try {
      const gift = decodeGift(code.value);
      const manifest = await (await fetch(new URL("../../assets/manifest.json", import.meta.url))).json();
      if (!isKnownGift(gift, manifest)) throw new Error("禮包裡有這個版本沒有的物品，請先更新遊戲");
      if (await openGames() > 1) throw new Error("遊戲開了好幾個分頁，請只留這一個再領取");
      const { name, jobLevel } = applyGift(localStorage, gift, who.value);
      note.className = "gift-note good";
      note.textContent = `已發給「${name}」${gift.job ? `，目前 Job ${jobLevel}` : ""}，正在重新載入…`;
      setTimeout(() => location.reload(), 900);
    } catch (error) {
      fail(error.message);
      submit.disabled = false;
    }
  };
  return {
    box,
    open() {
      const characters = readCharacters(localStorage);
      who.replaceChildren(...characters.map(({ id, name, level, jobLevel }) => {
        const option = new Option(`${name}（Lv.${level ?? 1}／Job ${jobLevel ?? 1}）`, id);
        option.dataset.name = name;
        return option;
      }));
      code.value = "";
      note.textContent = "";
      submit.disabled = !characters.length;
      if (!characters.length) fail("請先建立角色，再回到首頁領取");
      box.showModal();
      code.focus();
    },
  };
}

export const gift = {
  id: "gift", apiVersion: 1,
  hooks: {
    ready() {
      // 讓 GM 工具知道遊戲開著。分頁關閉時瀏覽器會自動釋放。
      navigator.locks?.request(playingLock, { mode: "shared" }, () => new Promise(() => {}));
      const style = make("link", { rel: "stylesheet", href: new URL("./gift.css", import.meta.url).href });
      const entry = make("button", { type: "button", id: "sp-gift", lang: "zh-Hant", className: "ro-btn sp-submit", textContent: "輸入禮包碼" });
      entry.style.gridColumn = "1 / -1";
      const dialog = createDialog();
      document.head.append(style);
      document.querySelector(".sp-start-actions").append(entry);
      document.body.append(dialog.box);
      entry.onclick = dialog.open;
      return () => { entry.remove(); dialog.box.remove(); style.remove(); };
    },
  },
};
