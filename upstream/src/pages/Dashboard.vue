<template>
    <div class="container-fluid">
        <div class="row">
            <div v-if="!$root.isMobile" class="col-12 col-md-5 col-xl-4 ps-0">
                <div>
                    <router-link to="/add" class="btn btn-primary mb-3">
                        <font-awesome-icon icon="plus" />
                        {{ $t("Add New Monitor") }}
                    </router-link>
                    <button type="button" class="btn btn-outline-secondary mb-3 ms-2" id="export-config-btn" @click="exportConfig">
                        导出监控配置
                    </button>
                </div>

                <div v-if="exportConfigText" class="card card-body mb-3" id="export-config-panel">
                    <label for="export-config-text">监控配置 JSON（可复制或下载）</label>
                    <textarea id="export-config-text" class="form-control" rows="6" :value="exportConfigText" readonly></textarea>
                    <a id="export-config-download" class="btn btn-primary mt-2" :href="exportConfigHref" download="uptime-kuma-monitors.json">下载 JSON</a>
                </div>
                <MonitorList :scrollbar="true" />
            </div>

            <div ref="container" class="col-12 col-md-7 col-xl-8 mb-3 gx-0">
                <!-- Add :key to disable vue router re-use the same component -->
                <router-view :key="$route.fullPath" :calculatedHeight="height" />
            </div>
        </div>
    </div>
</template>

<script>
import MonitorList from "../components/MonitorList.vue";

export default {
    components: {
        MonitorList,
    },
    data() {
        return {
            height: 0,
            exportConfigText: "",
            exportConfigHref: "",
        };
    },
    methods: {
        // New feature: export all monitors as a JSON document, without leaving the app.
        exportConfig() {
            const monitors = Object.values(this.$root.monitorList || {});
            const data = {
                exportedAt: new Date().toISOString(),
                version: "2.5.0",
                monitors,
            };
            const text = JSON.stringify(data, null, 2);
            this.exportConfigText = text;
            this.exportConfigHref = "data:application/json;charset=utf-8," + encodeURIComponent(text);
        },
    },
    mounted() {
        this.height = this.$refs.container.offsetHeight;
    },
};
</script>

<style lang="scss" scoped>
.container-fluid {
    width: 98%;
}
</style>
