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
function callSocket(method, ...args) {
    return new Promise((resolve, reject) => {
        try {
            dopameRoot().getSocket().emit(method, ...args, (res) => {
                if (res && res.ok) resolve(res);
                else reject(new Error((res && res.msg) || "调用失败"));
            });
        } catch (e) {
            reject(e);
        }
    });
}

actions.handle("list_monitors", async (args, call) => {
    const root = dopameRoot();
    return { ok: true, output: { monitors: Object.values(root.monitorList || {}) } };
});

actions.handle("add_http_monitor", async (args, call) => {
    if (typeof args.name !== "string" || typeof args.url !== "string") {
        return { error: { code: "bad_args", message: "缺少 name 或 url" } };
    }
    const monitor = {
        type: args.keyword ? "keyword" : "http",
        name: args.name,
        url: args.url,
        interval: 60,
        accepted_statuscodes: ["200-299"],
        conditions: [],
        maxretries: 0,
        keyword: args.keyword || null,
    };
    const res = await callSocket("add", monitor);
    return { ok: true, output: { monitorID: String(res.monitorID) } };
});

actions.handle("delete_monitor", async (args, call) => {
    if (typeof args.monitorID !== "string") {
        return { error: { code: "bad_args", message: "缺少 monitorID" } };
    }
    await callSocket("deleteMonitor", args.monitorID, false);
    return { ok: true, output: { ok: true } };
});

actions.handle("export_monitor_config", async (args, call) => {
    const root = dopameRoot();
    const json = JSON.stringify({ monitors: Object.values(root.monitorList || {}) }, null, 2);
    return { ok: true, output: { json } };
});

actions.handle("create_status_page", async (args, call) => {
    if (typeof args.title !== "string" || typeof args.slug !== "string") {
        return { error: { code: "bad_args", message: "缺少 title 或 slug" } };
    }
    const res = await callSocket("addStatusPage", args.title, args.slug);
    return { ok: true, output: { slug: res.slug } };
});
