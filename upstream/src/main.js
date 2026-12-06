import { actions } from "acde:actions";
import "bootstrap";
import { createApp, h } from "vue";
import contenteditable from "vue-contenteditable";
import Toast from "vue-toastification";
import "vue-toastification/dist/index.css";
import App from "./App.vue";
import "./assets/app.scss";
import "./assets/vue-datepicker.scss";
import { i18n } from "./i18n";
import { FontAwesomeIcon } from "./icon.js";
import datetime from "./mixins/datetime";
import mobile from "./mixins/mobile";
import publicMixin from "./mixins/public";
import socket from "./mixins/socket";
import theme from "./mixins/theme";
import lang from "./mixins/lang";
import { router } from "./router";
import { appName } from "./util.ts";
import dayjs from "dayjs";
import timezone from "./modules/dayjs/plugin/timezone";
import utc from "dayjs/plugin/utc";
import relativeTime from "dayjs/plugin/relativeTime";
import { loadToastSettings } from "./util-frontend";
dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.extend(relativeTime);

const app = createApp({
    mixins: [socket, theme, mobile, datetime, publicMixin, lang],
    data() {
        return {
            appName: appName,
        };
    },
    render: () => h(App),
});

app.use(router);
app.use(i18n);

app.use(Toast, loadToastSettings());
app.component("Editable", contenteditable);
app.component("FontAwesomeIcon", FontAwesomeIcon);

const dopameVueRoot = app.mount("#app");

// Service Worker
// Mainly for Webpush notification
if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/serviceWorker.js", { scope: "/" }).catch((error) => {
        console.error("Service worker registration failed:", error);
    });
}

// Expose the vue instance for development
if (process.env.NODE_ENV === "development") {
    console.log("Dev Only: window.app is the vue instance");
    window.app = app._instance;
}


// Dopame OS 总管调用：声明在 acde.config.jsonc，处理函数在这里注册。
function dopameRoot() {
    if (!dopameVueRoot) throw new Error("页面尚未就绪");
    return dopameVueRoot;
}

function actionError(code, message) {
    return { error: { code, message } };
}

async function waitForReady(signal, timeoutMs = 8000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
        if (signal?.aborted) throw new Error("调用已取消");
        const root = dopameVueRoot;
        const sock = root && typeof root.getSocket === "function" ? root.getSocket() : null;
        if (root && sock && sock.connected && root.loggedIn) {
            return root;
        }
        await new Promise((r) => setTimeout(r, 100));
    }
    const root = dopameVueRoot;
    const sock = root && typeof root.getSocket === "function" ? root.getSocket() : null;
    if (!root || !sock || !sock.connected) {
        const err = new Error("客户端尚未连接后端，请打开应用并完成初始化后再试");
        err.code = "not_ready";
        throw err;
    }
    if (!root.loggedIn) {
        const err = new Error("尚未登录 Uptime Kuma，请先在应用内完成登录或初始化");
        err.code = "not_logged_in";
        throw err;
    }
    return root;
}

function callSocket(method, args = [], signal, timeoutMs = 15000) {
    return new Promise((resolve, reject) => {
        let settled = false;
        const done = (fn, val) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            if (signal) signal.removeEventListener("abort", onAbort);
            fn(val);
        };
        const onAbort = () => done(reject, new Error("调用已取消"));
        const timer = setTimeout(() => done(reject, new Error("请求超时")), timeoutMs);
        if (signal) {
            if (signal.aborted) {
                onAbort();
                return;
            }
            signal.addEventListener("abort", onAbort, { once: true });
        }
        try {
            const sock = dopameRoot().getSocket();
            if (!sock) throw new Error("Socket 尚未就绪");
            sock.emit(method, ...args, (res) => {
                if (res && res.ok) done(resolve, res);
                else done(reject, new Error((res && res.msg) || "调用失败"));
            });
        } catch (e) {
            done(reject, e);
        }
    });
}

function formatMonitorStatus(root, m) {
    if (!m || !m.active) return "paused";
    const beat = root.lastHeartbeatList?.[m.id];
    if (!beat) return "unknown";
    if (beat.status === 1) return "up";
    if (beat.status === 0) return "down";
    if (beat.status === 2) return "pending";
    if (beat.status === 3) return "maintenance";
    return "unknown";
}

function sanitizeMonitorForExport(m) {
    const out = {};
    for (const [k, v] of Object.entries(m || {})) {
        if (typeof v !== "function") out[k] = v;
    }
    return out;
}

actions.handle("list_monitors", async (args, call) => {
    try {
        const root = await waitForReady(call?.signal);
        const monitors = Object.values(root.monitorList || {}).map((m) => ({
            id: m.id,
            name: m.name,
            type: m.type,
            url: m.url || m.hostname || "",
            active: !!m.active,
            status: formatMonitorStatus(root, m),
        }));
        return { ok: true, output: { monitors } };
    } catch (e) {
        return actionError(e.code || "failed", e instanceof Error ? e.message : String(e));
    }
});

actions.handle("add_http_monitor", async (args, call) => {
    const a = args && typeof args === "object" ? args : {};
    const name = typeof a.name === "string" ? a.name.trim() : "";
    const url = typeof a.url === "string" ? a.url.trim() : "";
    if (!name || !url) {
        return actionError("bad_args", "缺少 name 或 url");
    }
    try {
        await waitForReady(call?.signal);
        const keyword = typeof a.keyword === "string" && a.keyword.trim() ? a.keyword.trim() : null;
        const monitor = {
            type: keyword ? "keyword" : "http",
            name,
            url,
            method: "GET",
            interval: 60,
            retryInterval: 60,
            timeout: 48,
            maxredirects: 10,
            resendInterval: 0,
            httpBodyEncoding: "json",
            accepted_statuscodes: ["200-299"],
            conditions: [],
            maxretries: 0,
            ignoreTls: false,
            upsideDown: false,
            keyword,
        };
        const res = await callSocket("add", [monitor], call?.signal);
        return { ok: true, output: { monitorID: String(res.monitorID) } };
    } catch (e) {
        return actionError(e.code || "failed", e instanceof Error ? e.message : String(e));
    }
});

actions.handle("delete_monitor", async (args, call) => {
    const a = args && typeof args === "object" ? args : {};
    const rawId = typeof a.monitorID === "string" || typeof a.monitorID === "number" ? String(a.monitorID).trim() : "";
    if (!rawId) {
        return actionError("bad_args", "缺少 monitorID");
    }
    try {
        const root = await waitForReady(call?.signal);
        const numId = Number(rawId);
        const list = root.monitorList || {};
        const exists = (rawId in list) || (!Number.isNaN(numId) && numId in list);
        if (!exists) {
            return actionError("not_found", `未找到 ID 为 ${rawId} 的监控项`);
        }
        await callSocket("deleteMonitor", [!Number.isNaN(numId) ? numId : rawId, false], call?.signal);
        return { ok: true, output: { ok: true } };
    } catch (e) {
        return actionError(e.code || "failed", e instanceof Error ? e.message : String(e));
    }
});

actions.handle("export_monitor_config", async (args, call) => {
    try {
        const root = await waitForReady(call?.signal);
        const monitors = Object.values(root.monitorList || {}).map(sanitizeMonitorForExport);
        const json = JSON.stringify({
            exportedAt: new Date().toISOString(),
            version: "2.5.0",
            monitors,
        }, null, 2);
        return { ok: true, output: { json } };
    } catch (e) {
        return actionError(e.code || "failed", e instanceof Error ? e.message : String(e));
    }
});

actions.handle("create_status_page", async (args, call) => {
    const a = args && typeof args === "object" ? args : {};
    const title = typeof a.title === "string" ? a.title.trim() : "";
    const slug = typeof a.slug === "string" ? a.slug.trim() : "";
    if (!title || !slug) {
        return actionError("bad_args", "缺少 title 或 slug");
    }
    try {
        await waitForReady(call?.signal);
        const res = await callSocket("addStatusPage", [title, slug], call?.signal);
        return { ok: true, output: { slug: res.slug } };
    } catch (e) {
        return actionError(e.code || "failed", e instanceof Error ? e.message : String(e));
    }
});
