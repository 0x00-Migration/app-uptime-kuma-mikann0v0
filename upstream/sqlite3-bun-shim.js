// node-sqlite3 compatible shim backed by bun:sqlite, for Uptime Kuma on Bun.
const { Database: BunDatabase } = require("bun:sqlite");

const OPEN_READONLY = 1;
const OPEN_READWRITE = 2;
const OPEN_CREATE = 4;

function normalizeValue(v) {
    if (v instanceof Date) return v.getTime();
    return v;
}

function normalizeParams(params) {
    if (params == null) return [];
    if (Array.isArray(params)) return params.map(normalizeValue);
    if (typeof params === "object") {
        const out = {};
        for (const [k, v] of Object.entries(params)) {
            out[k] = normalizeValue(v);
        }
        return [out];
    }
    return [normalizeValue(params)];
}

function isMultiStatement(sql) {
    if (typeof sql !== "string") return false;
    const stripped = sql
        .replace(/'(?:''|[^'])*'/g, "''")
        .replace(/"(?:""|[^"])*"/g, '""')
        .replace(/--[^\n]*/g, "")
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .trim()
        .replace(/;+$/, "");
    return stripped.includes(";");
}

class Database {
    constructor(filename, flagsOrCallback, callback) {
        let flags = flagsOrCallback;
        if (typeof flags === "function") {
            callback = flags;
            flags = OPEN_READWRITE | OPEN_CREATE;
        }
        if (typeof flags !== "number") {
            flags = OPEN_READWRITE | OPEN_CREATE;
        }
        this.filename = filename;
        this.db = new BunDatabase(filename, {
            readonly: !(flags & OPEN_READWRITE),
            create: !!(flags & OPEN_CREATE),
        });
        if (callback) {
            process.nextTick(() => callback(null));
        }
    }

    _run(sql, params, callback) {
        try {
            const bound = normalizeParams(params);
            let result;
            if (bound.length === 0 && isMultiStatement(sql)) {
                this.db.exec(sql);
                result = { lastInsertRowid: 0, changes: 0 };
            } else {
                const stmt = this.db.prepare(sql);
                try {
                    result = bound.length > 0 ? stmt.run(...bound) : stmt.run();
                } finally {
                    stmt.finalize();
                }
            }
            const ctx = {
                lastID: Number(result.lastInsertRowid),
                changes: Number(result.changes),
            };
            if (callback) {
                process.nextTick(function () {
                    callback.call(ctx, null);
                });
            }
            return ctx;
        } catch (error) {
            if (callback) {
                process.nextTick(() => callback(error));
                return;
            }
            throw error;
        }
    }

    run(sql, params, callback) {
        if (typeof params === "function") {
            callback = params;
            params = [];
        }
        return this._run(sql, params, callback);
    }

    all(sql, params, callback) {
        if (typeof params === "function") {
            callback = params;
            params = [];
        }
        try {
            const bound = normalizeParams(params);
            let rows;
            if (bound.length === 0 && isMultiStatement(sql)) {
                this.db.exec(sql);
                rows = [];
            } else {
                const stmt = this.db.prepare(sql);
                try {
                    rows = bound.length > 0 ? stmt.all(...bound) : stmt.all();
                } finally {
                    stmt.finalize();
                }
            }
            if (callback) {
                process.nextTick(() => callback(null, rows));
            }
            return rows;
        } catch (error) {
            if (callback) {
                process.nextTick(() => callback(error));
                return;
            }
            throw error;
        }
    }

    get(sql, params, callback) {
        if (typeof params === "function") {
            callback = params;
            params = [];
        }
        try {
            const bound = normalizeParams(params);
            const stmt = this.db.prepare(sql);
            let row;
            try {
                row = bound.length > 0 ? stmt.get(...bound) : stmt.get();
            } finally {
                stmt.finalize();
            }
            if (callback) {
                process.nextTick(() => callback(null, row));
            }
            return row;
        } catch (error) {
            if (callback) {
                process.nextTick(() => callback(error));
                return;
            }
            throw error;
        }
    }

    exec(sql, callback) {
        try {
            this.db.exec(sql);
            if (callback) process.nextTick(() => callback(null));
        } catch (error) {
            if (callback) process.nextTick(() => callback(error));
            else throw error;
        }
    }

    serialize(fn) {
        if (typeof fn === "function") fn();
    }

    close(callback) {
        try {
            this.db.close();
            if (callback) process.nextTick(() => callback(null));
        } catch (error) {
            if (callback) process.nextTick(() => callback(error));
            else throw error;
        }
    }
}

module.exports = {
    Database,
    OPEN_READONLY,
    OPEN_READWRITE,
    OPEN_CREATE,
    verbose: () => module.exports,
};
