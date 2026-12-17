// Y3 开发助手面板：状态、启动/重启/停止、日志与 Lua 控制台、物编搜索。
// 所有动作都走插件的原生命令，面板只是它的一层界面。
import { connect } from "/_ohmygame/plugin-ui.js";

const host = await connect();
const $ = (id) => document.getElementById(id);

const logEl = $("log");
const codeEl = $("code");
const queryEl = $("query");
const resultsEl = $("results");
const detailEl = $("objectDetail");
const noticeEl = $("notice");
const runHint = $("runHint");
const execHint = $("execHint");

let cursor = 0;
let helperText = "";
let source = "helper";
let visible = true;
let polling = false;
let pollTimer;
let searchToken = 0;
let hintUntil = 0;

async function run(command, input) {
  return host.request("command.run", input === undefined ? { command } : { command, input });
}

function setText(id, value) {
  $(id).textContent = value || "—";
}

function renderLog() {
  logEl.textContent = helperText.trimEnd();
}

function appendHelperLine(text) {
  helperText += `${text}\n`;
  const lines = helperText.split("\n");
  if (lines.length > 500) helperText = lines.slice(-400).join("\n");
}

function renderStatus(status) {
  if (!status) return;
  setText("projectName", status.project ? status.project.name : "未识别");
  setText(
    "mapName",
    status.map ? `${status.map.name}${status.map.id ? `（#${status.map.id}）` : ""}` : "未识别",
  );
  setText("mapPath", status.map?.dir ?? "");
  setText("editorState", status.editor.found ? status.editor.path : status.editor.error);
  setText("cloudState", status.cloudScript ? "已启用（cloud_script）" : "无 cloud_script");
  setText(
    "gameState",
    status.game.running
      ? `运行中 · PID ${status.game.processes.map((item) => item.pid).join(", ")}`
      : "未运行",
  );
  setText(
    "portState",
    status.helper.listening ? `127.0.0.1:${status.helper.port}` : status.helper.error || "未监听",
  );
  const clients = status.helper.clients ?? [];
  setText(
    "clientState",
    clients.length
      ? clients.map((client) => `${client.name}【${client.playerId ?? "?"}】`).join("、")
      : "未连接",
  );
  if (status.targetError) {
    runHint.textContent = status.targetError;
  } else if (Date.now() < hintUntil) {
    // 刚操作完的提示保留几秒，不要被轮询刷掉。
  } else if (status.game.running) {
    runHint.textContent = "改完物编或脚本后点“重启”即可验证；日志和 Lua 命令直接对应正在运行的游戏。";
  } else {
    runHint.textContent = "启动后游戏会自动连上助手，日志和 Lua 控制台随即可用。";
  }
}

function showNotice(show, message) {
  noticeEl.hidden = !show;
  if (show && message) {
    noticeEl.textContent = message;
  }
}

async function refresh() {
  try {
    const result = await run("poll", { since: cursor });
    cursor = result.cursor ?? cursor;
    if (source === "helper" && Array.isArray(result.lines)) {
      for (const line of result.lines) appendHelperLine(`${line.at} ${line.text}`);
      if (result.lines.length > 0) renderLog();
    }
    renderStatus(result.status);
    showNotice(false);
  } catch (error) {
    showNotice(true, `读取运行状态失败：${error?.message ?? error}`);
  }
}

async function pollLoop() {
  if (!visible) {
    polling = false;
    return;
  }
  polling = true;
  await refresh();
  if (!visible) {
    polling = false;
    return;
  }
  pollTimer = setTimeout(pollLoop, noticeEl.hidden ? 2000 : 15000);
}

function stopPolling() {
  clearTimeout(pollTimer);
  polling = false;
}

async function setSource(next) {
  source = next;
  for (const kind of ["helper", "game", "editor"]) {
    $(`src-${kind}`).setAttribute("variant", kind === next ? "primary" : "ghost");
  }
  if (next === "helper") {
    renderLog();
    return;
  }
  logEl.textContent = "读取中…";
  try {
    const result = await run("logs", { source: next, lines: 200 });
    logEl.textContent = result.text?.trim() || result.note || "（空）";
  } catch (error) {
    logEl.textContent = String(error?.message ?? error);
  }
}

async function execute() {
  const code = (codeEl.value ?? "").trim();
  if (!code) return;
  execHint.textContent = "已发送，等待游戏回执…";
  codeEl.setAttribute("disabled", "");
  try {
    await run("exec", { code });
    appendHelperLine(`${new Date().toLocaleTimeString("zh-CN", { hour12: false })} > ${code}`);
    if (source === "helper") renderLog();
    execHint.textContent = "已执行，输出会出现在助手日志里。";
    codeEl.value = "";
  } catch (error) {
    execHint.textContent = String(error?.message ?? error);
  } finally {
    codeEl.removeAttribute("disabled");
  }
}

function showDetail(result) {
  const lines = [
    `类型：${result.typeLabel}（${result.type}）`,
    `名称：${result.name}`,
    `key：${result.key}  ·  文件名：${result.id}`,
    `文件：${result.file}`,
  ];
  if (result.field) lines.push(`字段：${result.field} = ${result.value}`);
  detailEl.textContent = lines.join("\n");
  detailEl.hidden = false;
}

function renderResults(data) {
  resultsEl.innerHTML = "";
  const list = document.createElement("omg-list");
  if (!data.results?.length) {
    const empty = document.createElement("div");
    empty.className = "emptyRow";
    empty.textContent = `没有匹配的物编。已扫描 ${data.scanned} 个文件。`;
    resultsEl.append(empty);
    return;
  }
  for (const result of data.results) {
    const item = document.createElement("omg-list-item");
    item.className = "resultRow";
    item.setAttribute("heading", result.name);
    const parts = [`${result.typeLabel} · key ${result.key}`];
    if (result.field) parts.push(`${result.field} = ${result.value}`);
    item.setAttribute("description", parts.join("  ·  "));
    item.addEventListener("click", () => showDetail(result));
    list.append(item);
  }
  resultsEl.append(list);
  if (data.truncated) {
    const more = document.createElement("div");
    more.className = "emptyRow";
    more.textContent = "结果较多，已截断；把搜索词写得更具体一些。";
    resultsEl.append(more);
  }
}

async function search() {
  const query = (queryEl.value ?? "").trim();
  if (!query) return;
  const token = ++searchToken;
  detailEl.hidden = true;
  resultsEl.innerHTML = "";
  const loading = document.createElement("div");
  loading.className = "emptyRow";
  loading.textContent = "搜索中…";
  resultsEl.append(loading);
  try {
    const data = await run("search", { query, limit: 15 });
    if (token !== searchToken) return;
    renderResults(data);
  } catch (error) {
    if (token !== searchToken) return;
    resultsEl.innerHTML = "";
    const failed = document.createElement("div");
    failed.className = "emptyRow";
    failed.textContent = String(error?.message ?? error);
    resultsEl.append(failed);
  }
}

for (const kind of ["helper", "game", "editor"]) {
  $(`src-${kind}`).addEventListener("click", () => setSource(kind));
}

$("refreshLogs").addEventListener("click", () => {
  if (source === "helper") {
    refresh();
  } else {
    setSource(source);
  }
});

$("exec").addEventListener("click", execute);
codeEl.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    execute();
  }
});

$("search").addEventListener("click", search);
queryEl.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    search();
  }
});

for (const [id, label] of [
  ["launch", "启动"],
  ["restart", "重启"],
  ["stop", "停止"],
  ["openFolder", "打开地图目录"],
]) {
  const button = $(id);
  if (!button) continue;
  button.addEventListener("omg-command-result", (event) => {
    const result = event.detail?.result;
    if (id === "launch" || id === "restart") {
      hintUntil = Date.now() + 8000;
      runHint.textContent = result?.pid
        ? `已启动（进程 ${result.pid}，端口 ${result.port}），等待游戏连接…`
        : `${label}完成。`;
    } else if (result?.stopped !== undefined) {
      hintUntil = Date.now() + 8000;
      runHint.textContent = `已停止 ${result.stopped} 个游戏进程。`;
    }
    refresh();
  });
  button.addEventListener("omg-command-error", (event) => {
    hintUntil = Date.now() + 8000;
    runHint.textContent = `${label}失败：${event.detail?.error ?? "未知错误"}`;
  });
}

host.on("visibility", ({ visible: value }) => {
  visible = value;
  if (visible && !polling) pollLoop();
  if (!visible) stopPolling();
});

renderLog();
pollLoop();
