/* AI Studio Chat — static GitHub Pages app */

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => Array.from(document.querySelectorAll(selector));

const STORAGE_KEY = "ai-studio-chat:v1";
const SETTINGS_KEY = "ai-studio-chat:settings:v1";

const defaultSettings = {
  apiKey: "",
  baseUrl: "https://api.openai.com/v1",
  textModel: "gpt-4.1-mini",
  imageModel: "gpt-image-1",
  imageSize: "1024x1024",
  systemPrompt:
    "Ты полезный AI-ассистент. Отвечай по-русски, пиши аккуратный код, используй Markdown, объясняй кратко и по делу."
};

const state = {
  chats: {},
  currentId: null,
  mode: "chat",
  attachments: [],
  settings: { ...defaultSettings },
  abortController: null
};

const modeHints = {
  chat: "Режим: обычный AI чат с генерацией кода и markdown.",
  code: "Режим: генерация, объяснение и отладка кода.",
  image: "Режим: генерация изображений по текстовому описанию.",
  files: "Режим: анализ файлов и изображений."
};

document.addEventListener("DOMContentLoaded", init);

function init() {
  configureMarkdown();
  configurePdfJs();
  loadSettings();
  loadChats();

  if (!state.currentId || !state.chats[state.currentId]) {
    createChat("Новый чат");
  }

  bindEvents();
  syncSettingsUi();
  updateApiStatus();
  setMode(state.mode || "chat");
  renderChatList();
  renderMessages();
}

function configureMarkdown() {
  marked.setOptions({
    gfm: true,
    breaks: true,
    highlight(code, lang) {
      const language = hljs.getLanguage(lang) ? lang : "plaintext";
      return hljs.highlight(code, { language }).value;
    }
  });
}

function configurePdfJs() {
  if (window.pdfjsLib) {
    pdfjsLib.GlobalWorkerOptions.workerSrc =
      "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js";
  }
}

function bindEvents() {
  $("#newChatBtn").addEventListener("click", () => createChat("Новый чат"));
  $("#clearAllBtn").addEventListener("click", clearAllChats);

  $("#composer").addEventListener("submit", (event) => {
    event.preventDefault();
    sendCurrentPrompt();
  });

  $("#prompt").addEventListener("input", autoResizePrompt);
  $("#prompt").addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      sendCurrentPrompt();
    }
  });

  $("#fileInput").addEventListener("change", async (event) => {
    await addFiles(event.target.files);
    event.target.value = "";
  });

  $("#imageModeBtn").addEventListener("click", () => setMode("image"));
  $("#codeModeBtn").addEventListener("click", () => setMode("code"));

  $$(".nav-item").forEach((btn) => {
    btn.addEventListener("click", () => setMode(btn.dataset.mode));
  });

  $$(".example").forEach((btn) => {
    btn.addEventListener("click", () => {
      $("#prompt").value = btn.dataset.prompt;
      autoResizePrompt();
      $("#prompt").focus();
    });
  });

  $$(".tool-card[data-mode-card]").forEach((card) => {
    card.addEventListener("click", () => setMode(card.dataset.modeCard));
  });

  $("#settingsBtn").addEventListener("click", openSettings);
  $("#saveSettingsBtn").addEventListener("click", openSettings);
  $("#saveModalBtn").addEventListener("click", saveSettingsFromUi);
  $("#forgetKeyBtn").addEventListener("click", forgetKey);

  $("#modelSelect").addEventListener("change", (event) => {
    state.settings.textModel = event.target.value;
    $("#textModelInput").value = event.target.value;
    saveSettings();
  });

  $("#exportMdBtn").addEventListener("click", exportMarkdown);
  $("#exportJsonBtn").addEventListener("click", exportJson);
  $("#downloadHtmlBtn").addEventListener("click", exportHtml);
  $("#copyChatBtn").addEventListener("click", copyChat);
  $("#resetBtn").addEventListener("click", resetLocalData);

  const dropzone = $("#dropzone");
  window.addEventListener("dragenter", (e) => {
    e.preventDefault();
    dropzone.classList.remove("hidden");
  });

  window.addEventListener("dragover", (e) => e.preventDefault());

  window.addEventListener("dragleave", (e) => {
    if (e.clientX <= 0 || e.clientY <= 0) dropzone.classList.add("hidden");
  });

  window.addEventListener("drop", async (e) => {
    e.preventDefault();
    dropzone.classList.add("hidden");
    await addFiles(e.dataTransfer.files);
  });
}

function loadSettings() {
  const saved = localStorage.getItem(SETTINGS_KEY);
  if (saved) {
    try {
      state.settings = { ...defaultSettings, ...JSON.parse(saved) };
    } catch {
      state.settings = { ...defaultSettings };
    }
  }
}

function saveSettings() {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(state.settings));
  updateApiStatus();
}

function syncSettingsUi() {
  $("#apiKeyInput").value = state.settings.apiKey || "";
  $("#baseUrlInput").value = state.settings.baseUrl || defaultSettings.baseUrl;
  $("#textModelInput").value = state.settings.textModel || defaultSettings.textModel;
  $("#imageModelInput").value = state.settings.imageModel || defaultSettings.imageModel;
  $("#imageSizeInput").value = state.settings.imageSize || defaultSettings.imageSize;
  $("#systemPromptInput").value = state.settings.systemPrompt || defaultSettings.systemPrompt;
  $("#modelSelect").value = state.settings.textModel || defaultSettings.textModel;
}

function saveSettingsFromUi() {
  state.settings = {
    apiKey: $("#apiKeyInput").value.trim(),
    baseUrl: stripTrailingSlash($("#baseUrlInput").value.trim() || defaultSettings.baseUrl),
    textModel: $("#textModelInput").value.trim() || defaultSettings.textModel,
    imageModel: $("#imageModelInput").value.trim() || defaultSettings.imageModel,
    imageSize: $("#imageSizeInput").value,
    systemPrompt: $("#systemPromptInput").value.trim() || defaultSettings.systemPrompt
  };

  saveSettings();
  syncSettingsUi();
  toast("Настройки сохранены.");
}

function forgetKey() {
  state.settings.apiKey = "";
  saveSettings();
  syncSettingsUi();
  toast("API-ключ удалён из браузера.");
}

function openSettings() {
  syncSettingsUi();
  $("#settingsModal").showModal();
}

function updateApiStatus() {
  const el = $("#connectionStatus");
  if (state.settings.apiKey) {
    el.textContent = "API настроен";
    el.className = "status-dot good";
  } else {
    el.textContent = "API не настроен";
    el.className = "status-dot bad";
  }
}

function loadChats() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) return;

  try {
    const parsed = JSON.parse(saved);
    state.chats = parsed.chats || {};
    state.currentId = parsed.currentId || null;
  } catch {
    state.chats = {};
    state.currentId = null;
  }
}

function saveChats() {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      currentId: state.currentId,
      chats: state.chats
    })
  );
}

function createChat(title = "Новый чат") {
  const id = crypto.randomUUID ? crypto.randomUUID() : String(Date.now());
  state.chats[id] = {
    id,
    title,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    messages: []
  };
  state.currentId = id;
  state.attachments = [];
  saveChats();
  renderChatList();
  renderMessages();
  renderAttachments();
  $("#prompt").focus();
}

function getCurrentChat() {
  return state.chats[state.currentId];
}

function renameCurrentChatFromPrompt(prompt) {
  const chat = getCurrentChat();
  if (!chat || chat.messages.length > 1) return;
  const title = prompt.replace(/\s+/g, " ").trim().slice(0, 42);
  chat.title = title || "Новый чат";
  chat.updatedAt = new Date().toISOString();
}

function renderChatList() {
  const list = $("#chatList");
  list.innerHTML = "";

  const chats = Object.values(state.chats).sort(
    (a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)
  );

  chats.forEach((chat) => {
    const btn = document.createElement("button");
    btn.className = "chat-item" + (chat.id === state.currentId ? " active" : "");
    btn.innerHTML = `
      ${escapeHtml(chat.title || "Новый чат")}
      <span>${formatDate(chat.updatedAt)}</span>
    `;
    btn.addEventListener("click", () => {
      state.currentId = chat.id;
      state.attachments = [];
      saveChats();
      renderChatList();
      renderMessages();
      renderAttachments();
    });
    list.appendChild(btn);
  });
}

function renderMessages() {
  const chat = getCurrentChat();
  $("#chatTitle").textContent = chat?.title || "Новый чат";
  $("#modeHint").textContent = modeHints[state.mode] || modeHints.chat;

  const container = $("#messages");
  container.innerHTML = "";

  if (!chat || chat.messages.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-card">
          <h2>AI чат для GitHub Pages</h2>
          <p>Укажи API-ключ в настройках, затем пиши сообщения, генерируй код, картинки и анализируй файлы.</p>
          <p class="tiny">Ключ хранится локально в браузере. Для публичного продукта нужен backend-proxy.</p>
        </div>
      </div>
    `;
    return;
  }

  for (const message of chat.messages) {
    appendMessageElement(message);
  }

  postProcessCodeBlocks();
  scrollToBottom();
}

function appendMessageElement(message) {
  const container = $("#messages");
  const node = document.createElement("article");
  node.className = `message ${message.role === "user" ? "user" : "assistant"}`;

  const avatar = document.createElement("div");
  avatar.className = "avatar";
  avatar.textContent = message.role === "user" ? "Вы" : "AI";

  const bubble = document.createElement("div");
  bubble.className = "bubble";

  const content = document.createElement("div");
  content.className = "bubble-content";

  if (message.type === "image_result") {
    content.innerHTML = `
      <div class="image-result">
        <p>${escapeHtml(message.caption || "Изображение готово.")}</p>
        <img src="${message.src}" alt="${escapeHtml(message.prompt || "AI image")}" loading="lazy" />
        <a class="ghost-btn" download="ai-image.png" href="${message.src}">Скачать изображение</a>
      </div>
    `;
  } else {
    content.innerHTML = marked.parse(extractRenderableText(message));
  }

  bubble.appendChild(content);
  node.appendChild(avatar);
  node.appendChild(bubble);
  container.appendChild(node);

  return content;
}

function extractRenderableText(message) {
  if (typeof message.content === "string") return message.content;
  if (Array.isArray(message.content)) {
    return message.content
      .filter((part) => part.type === "input_text" || part.type === "text")
      .map((part) => part.text || "")
      .join("\n\n");
  }
  return "";
}

function setMode(mode) {
  state.mode = mode;
  $$(".nav-item").forEach((btn) => btn.classList.toggle("active", btn.dataset.mode === mode));
  $$(".tool-card[data-mode-card]").forEach((card) =>
    card.classList.toggle("active", card.dataset.modeCard === mode)
  );

  $("#modeHint").textContent = modeHints[mode] || modeHints.chat;

  const prompt = $("#prompt");
  if (mode === "image") {
    prompt.placeholder = "Опиши изображение, например: киберпанк город ночью, неон, дождь...";
  } else if (mode === "code") {
    prompt.placeholder = "Опиши задачу по коду, например: сделай лендинг на HTML/CSS/JS...";
  } else if (mode === "files") {
    prompt.placeholder = "Прикрепи файл и напиши, что нужно проанализировать...";
  } else {
    prompt.placeholder = "Напишите сообщение...";
  }
}

async function sendCurrentPrompt() {
  const promptEl = $("#prompt");
  const rawText = promptEl.value.trim();

  if (!rawText && state.attachments.length === 0) return;

  if (!state.settings.apiKey) {
    openSettings();
    toast("Сначала добавь OpenAI API key.");
    return;
  }

  if (state.mode === "image") {
    await generateImage(rawText);
    return;
  }

  await sendChat(rawText);
}

async function sendChat(text) {
  const chat = getCurrentChat();
  if (!chat) return;

  const userMessage = buildUserMessage(text);
  chat.messages.push(userMessage);
  renameCurrentChatFromPrompt(text || "Анализ файла");
  chat.updatedAt = new Date().toISOString();

  $("#prompt").value = "";
  autoResizePrompt();
  state.attachments = [];
  saveChats();
  renderChatList();
  renderAttachments();
  renderMessages();

  const assistantMessage = {
    role: "assistant",
    content: "",
    createdAt: new Date().toISOString()
  };

  chat.messages.push(assistantMessage);
  const contentEl = appendMessageElement(assistantMessage);
  scrollToBottom();

  try {
    await streamOpenAIResponse(chat.messages, (delta) => {
      assistantMessage.content += delta;
      contentEl.innerHTML = marked.parse(assistantMessage.content);
      postProcessCodeBlocks();
      scrollToBottom();
    });

    chat.updatedAt = new Date().toISOString();
    saveChats();
    renderChatList();
  } catch (error) {
    assistantMessage.content += `\n\n> Ошибка: ${error.message}`;
    contentEl.innerHTML = marked.parse(assistantMessage.content);
    saveChats();
    toast(error.message);
  }
}

function buildUserMessage(text) {
  let contentText = text || "";

  for (const file of state.attachments) {
    if (file.kind === "text") {
      contentText += `\n\n---\nФайл: ${file.name}\nТип: ${file.mime || "text"}\nСодержимое:\n${file.text.slice(0, 120000)}\n---`;
    }
  }

  const imageParts = state.attachments
    .filter((file) => file.kind === "image")
    .map((file) => ({
      type: "input_image",
      image_url: file.dataUrl
    }));

  const content =
    imageParts.length > 0
      ? [{ type: "input_text", text: contentText || "Проанализируй изображение." }, ...imageParts]
      : contentText;

  return {
    role: "user",
    content,
    createdAt: new Date().toISOString()
  };
}

async function streamOpenAIResponse(messages, onDelta) {
  const payload = {
    model: state.settings.textModel,
    instructions: state.settings.systemPrompt,
    input: toOpenAIInput(messages),
    stream: true
  };

  state.abortController = new AbortController();

  const response = await fetch(`${state.settings.baseUrl}/responses`, {
    method: "POST",
    headers: openAIHeaders(),
    body: JSON.stringify(payload),
    signal: state.abortController.signal
  });

  if (!response.ok) {
    const detail = await safeReadError(response);
    throw new Error(detail || `API error ${response.status}`);
  }

  if (!response.body) {
    const json = await response.json();
    onDelta(extractOutputText(json));
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const chunks = buffer.split("\n\n");
    buffer = chunks.pop() || "";

    for (const chunk of chunks) {
      const dataLines = chunk
        .split("\n")
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.replace(/^data:\s?/, ""));

      for (const line of dataLines) {
        if (!line || line === "[DONE]") continue;

        try {
          const event = JSON.parse(line);
          if (event.type === "response.output_text.delta" && event.delta) {
            onDelta(event.delta);
          } else if (event.type === "response.completed" && !event.response?.output_text) {
            // no-op; deltas have already been processed
          } else if (event.type === "error") {
            throw new Error(event.error?.message || "OpenAI stream error");
          }
        } catch (err) {
          if (err.message.includes("OpenAI stream error")) throw err;
        }
      }
    }
  }
}

function toOpenAIInput(messages) {
  return messages
    .filter((m) => m.type !== "image_result")
    .map((m) => ({
      role: m.role === "assistant" ? "assistant" : "user",
      content: m.content
    }));
}

async function generateImage(promptText) {
  const prompt = promptText || "Абстрактный футуристический интерфейс AI-чата, неон, тёмная тема";

  const chat = getCurrentChat();
  chat.messages.push({
    role: "user",
    content: `Сгенерируй изображение: ${prompt}`,
    createdAt: new Date().toISOString()
  });
  renameCurrentChatFromPrompt(prompt);
  chat.updatedAt = new Date().toISOString();

  $("#prompt").value = "";
  saveChats();
  renderChatList();
  renderMessages();

  const placeholder = {
    role: "assistant",
    content: "Генерирую изображение...",
    createdAt: new Date().toISOString()
  };
  chat.messages.push(placeholder);
  const contentEl = appendMessageElement(placeholder);
  scrollToBottom();

  try {
    const response = await fetch(`${state.settings.baseUrl}/images/generations`, {
      method: "POST",
      headers: openAIHeaders(),
      body: JSON.stringify({
        model: state.settings.imageModel,
        prompt,
        size: state.settings.imageSize
      })
    });

    if (!response.ok) {
      const detail = await safeReadError(response);
      throw new Error(detail || `Image API error ${response.status}`);
    }

    const data = await response.json();
    const item = data.data?.[0];

    const src = item?.b64_json
      ? `data:image/png;base64,${item.b64_json}`
      : item?.url;

    if (!src) {
      throw new Error("API не вернул изображение.");
    }

    Object.assign(placeholder, {
      type: "image_result",
      caption: "Готово. Изображение сгенерировано.",
      prompt,
      src
    });

    contentEl.innerHTML = `
      <div class="image-result">
        <p>Готово. Изображение сгенерировано.</p>
        <img src="${src}" alt="${escapeHtml(prompt)}" />
        <a class="ghost-btn" download="ai-image.png" href="${src}">Скачать изображение</a>
      </div>
    `;

    chat.updatedAt = new Date().toISOString();
    saveChats();
  } catch (error) {
    placeholder.content = `> Ошибка генерации изображения: ${error.message}`;
    contentEl.innerHTML = marked.parse(placeholder.content);
    saveChats();
    toast(error.message);
  }
}

function openAIHeaders() {
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${state.settings.apiKey}`
  };
}

async function safeReadError(response) {
  try {
    const json = await response.json();
    return json.error?.message || JSON.stringify(json);
  } catch {
    return await response.text();
  }
}

function extractOutputText(json) {
  if (json.output_text) return json.output_text;
  if (!Array.isArray(json.output)) return "";

  return json.output
    .flatMap((item) => item.content || [])
    .map((part) => part.text || "")
    .join("");
}

async function addFiles(fileList) {
  const files = Array.from(fileList || []);
  for (const file of files) {
    try {
      const parsed = await parseFile(file);
      state.attachments.push(parsed);
    } catch (error) {
      toast(`Не удалось прочитать ${file.name}: ${error.message}`);
    }
  }

  if (files.length) {
    setMode("files");
    renderAttachments();
  }
}

async function parseFile(file) {
  if (file.type.startsWith("image/")) {
    return {
      id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${file.name}`,
      kind: "image",
      name: file.name,
      mime: file.type,
      size: file.size,
      dataUrl: await readAsDataUrl(file)
    };
  }

  if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
    return {
      id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${file.name}`,
      kind: "text",
      name: file.name,
      mime: file.type,
      size: file.size,
      text: await extractPdfText(file)
    };
  }

  return {
    id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${file.name}`,
    kind: "text",
    name: file.name,
    mime: file.type,
    size: file.size,
    text: await readAsText(file)
  };
}

function renderAttachments() {
  const container = $("#attachments");
  container.innerHTML = "";

  for (const file of state.attachments) {
    const chip = document.createElement("div");
    chip.className = "attachment-chip";
    chip.innerHTML = `
      <span>${file.kind === "image" ? "🖼" : "📄"} ${escapeHtml(file.name)} · ${formatBytes(file.size)}</span>
      <button title="Убрать файл">✕</button>
    `;

    chip.querySelector("button").addEventListener("click", () => {
      state.attachments = state.attachments.filter((item) => item.id !== file.id);
      renderAttachments();
    });

    container.appendChild(chip);
  }
}

async function extractPdfText(file) {
  if (!window.pdfjsLib) {
    throw new Error("PDF.js не загрузился.");
  }

  const buffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
  const pages = [];

  for (let i = 1; i <= pdf.numPages; i += 1) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const text = content.items.map((item) => item.str).join(" ");
    pages.push(`Страница ${i}:\n${text}`);
  }

  return pages.join("\n\n");
}

function readAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("FileReader error"));
    reader.onload = () => resolve(String(reader.result || ""));
    reader.readAsText(file);
  });
}

function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("FileReader error"));
    reader.onload = () => resolve(String(reader.result || ""));
    reader.readAsDataURL(file);
  });
}

function postProcessCodeBlocks() {
  $$("pre code").forEach((block) => {
    if (!block.dataset.highlighted) {
      hljs.highlightElement(block);
    }

    const pre = block.parentElement;
    if (pre && !pre.querySelector(".copy-code")) {
      const btn = document.createElement("button");
      btn.className = "copy-code";
      btn.textContent = "Копировать";
      btn.addEventListener("click", async () => {
        await navigator.clipboard.writeText(block.innerText);
        toast("Код скопирован.");
      });
      pre.appendChild(btn);
    }
  });
}

function autoResizePrompt() {
  const el = $("#prompt");
  el.style.height = "auto";
  el.style.height = `${Math.min(el.scrollHeight, 170)}px`;
}

function clearAllChats() {
  if (!confirm("Удалить все чаты из этого браузера?")) return;
  state.chats = {};
  state.currentId = null;
  saveChats();
  createChat("Новый чат");
}

function resetLocalData() {
  if (!confirm("Сбросить чаты и настройки API в этом браузере?")) return;
  localStorage.removeItem(STORAGE_KEY);
  localStorage.removeItem(SETTINGS_KEY);
  location.reload();
}

function exportMarkdown() {
  const chat = getCurrentChat();
  const md = chatToMarkdown(chat);
  downloadBlob(`${safeFileName(chat.title)}.md`, md, "text/markdown");
}

function exportJson() {
  const chat = getCurrentChat();
  downloadBlob(`${safeFileName(chat.title)}.json`, JSON.stringify(chat, null, 2), "application/json");
}

function exportHtml() {
  const chat = getCurrentChat();
  const html = `<!doctype html>
<html lang="ru">
<meta charset="utf-8">
<title>${escapeHtml(chat.title)}</title>
<style>
body{font-family:system-ui;max-width:900px;margin:40px auto;line-height:1.6}
pre{background:#111827;color:#f8fafc;padding:16px;border-radius:12px;overflow:auto}
img{max-width:100%;border-radius:12px}
.message{margin:24px 0;padding:16px;border:1px solid #ddd;border-radius:16px}
.role{font-weight:700}
</style>
<body>
<h1>${escapeHtml(chat.title)}</h1>
${chat.messages.map((m) => `
<section class="message">
<div class="role">${m.role === "user" ? "Пользователь" : "AI"}</div>
<div>${m.type === "image_result" ? `<img src="${m.src}" alt="${escapeHtml(m.prompt || "")}">` : marked.parse(extractRenderableText(m))}</div>
</section>`).join("")}
</body></html>`;
  downloadBlob(`${safeFileName(chat.title)}.html`, html, "text/html");
}

async function copyChat() {
  await navigator.clipboard.writeText(chatToMarkdown(getCurrentChat()));
  toast("Чат скопирован в буфер.");
}

function chatToMarkdown(chat) {
  if (!chat) return "";
  return `# ${chat.title}\n\n` + chat.messages.map((m) => {
    const role = m.role === "user" ? "Пользователь" : "AI";
    if (m.type === "image_result") {
      return `## ${role}\n\n${m.caption || "Изображение"}\n\nPrompt: ${m.prompt || ""}\n`;
    }
    return `## ${role}\n\n${extractRenderableText(m)}\n`;
  }).join("\n---\n\n");
}

function downloadBlob(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function toast(message) {
  const el = $("#toast");
  el.textContent = message;
  el.classList.remove("hidden");
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => el.classList.add("hidden"), 3400);
}

function formatDate(date) {
  return new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(date));
}

function formatBytes(bytes) {
  if (!bytes) return "0 Б";
  const units = ["Б", "КБ", "МБ", "ГБ"];
  let size = bytes;
  let index = 0;
  while (size >= 1024 && index < units.length - 1) {
    size /= 1024;
    index += 1;
  }
  return `${size.toFixed(index ? 1 : 0)} ${units[index]}`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function safeFileName(value) {
  return String(value || "chat")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 70) || "chat";
}

function stripTrailingSlash(value) {
  return value.replace(/\/+$/, "");
}
