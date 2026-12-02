// Dopame patch: statically collected models for the bundled backend.
module.exports = {
    api_key: require("./model/api_key"),
    docker_host: require("./model/docker_host"),
    domain_expiry: require("./model/domain_expiry"),
    group: require("./model/group"),
    heartbeat: require("./model/heartbeat"),
    incident: require("./model/incident"),
    maintenance: require("./model/maintenance"),
    monitor: require("./model/monitor"),
    proxy: require("./model/proxy"),
    remote_browser: require("./model/remote_browser"),
    status_page: require("./model/status_page"),
    tag: require("./model/tag"),
    user: require("./model/user"),
};
