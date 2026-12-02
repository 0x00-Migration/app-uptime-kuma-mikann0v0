// node-sqlite3 compatible shim backed by bun:sqlite, for Uptime Kuma on Bun.
const { Database: BunDatabase } = require("bun:sqlite");

const OPEN_READONLY = 1;
const OPEN_READWRITE = 2;
const OPEN_CREATE = 4;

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
            let result;
            if (params.length > 0) {
                result = this.db.query(sql).run(...params);
            } else {
                try {
                    result = this.db.query(sql).run();
                } catch (e) {
                    // Multiple statements (migration files) need exec().
                    this.db.exec(sql);
                    result = { lastInsertRowid: 0, changes: 0 };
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
        if (params == null) params = [];
        return this._run(sql, params, callback);
    }

    all(sql, params, callback) {
        if (typeof params === "function") {
            callback = params;
            params = [];
        }
        if (params == null) params = [];
        try {
            let rows;
            if (params.length > 0) {
                rows = this.db.query(sql).all(...params);
            } else {
                try {
                    rows = this.db.query(sql).all();
                } catch (e) {
                    // Migration files hold multiple statements (PRAGMA + UPDATE...).
                    this.db.exec(sql);
                    rows = [];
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
        if (params == null) params = [];
        try {
            const row = params.length > 0 ? this.db.query(sql).get(...params) : this.db.query(sql).get();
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
