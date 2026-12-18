'use strict';

// Scope only watches opened by this app. The kit owns its earlier clock,
// input and lifecycle watches. Several diagnostic clients subscribe to the
// sleep guards internally, without exposing their subscription handles.
function create(source) {
    const signals = Object.create(source || null);
    const pending = new Set();
    let closed = false;

    async function watch(iface, instance, handlers, log, options) {
        if (closed) return {iface, error:'closed'};
        let released = false;
        const callbacks = {};
        Object.keys(handlers || {}).forEach(key => {
            callbacks[key] = value => {
                if (!closed && !released) return handlers[key](value);
            };
        });
        let sub;
        try {
            sub = await source.watch(iface, instance, callbacks, log, options);
        } catch (err) {
            released = true;
            throw err;
        }
        if (!sub || typeof sub.shutdown !== 'function') return sub;
        function shutdown() {
            if (released) return;
            released = true;
            pending.delete(shutdown);
            return sub.shutdown();
        }
        if (closed) {
            await shutdown();
            return {iface, error:'closed'};
        }
        pending.add(shutdown);
        // Forward changing properties such as availability, without mutating
        // the SDK handle or taking ownership of a shared signals object.
        return Object.create(sub, {shutdown:{value:shutdown}});
    }
    if (source && typeof source.watch === 'function') {
        Object.defineProperty(signals, 'watch', {value:watch});
    }
    function close() {
        closed = true;
        pending.forEach(shutdown => {
            try { Promise.resolve(shutdown()).catch(() => {}); }
            catch (_) { /* continue releasing the other watches */ }
        });
    }
    return {signals, close};
}

module.exports = {create};
