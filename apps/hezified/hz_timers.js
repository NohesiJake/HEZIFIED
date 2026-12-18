'use strict';
// Main application-owned timers. Closing the scope prevents delayed
// callbacks from recreating timers after an application shutdown.
function create() {
    const handles = new Set();
    let closed = false;
    const inert = {unref() {}};
    function later(fn, ms) {
        if (closed) return inert;
        const handle = setTimeout(() => { handles.delete(handle); if (!closed) fn(); }, ms);
        handles.add(handle); return handle;
    }
    function every(fn, ms) {
        if (closed) return inert;
        const handle = setInterval(() => { if (!closed) fn(); }, ms);
        handles.add(handle); return handle;
    }
    function clear(handle) {
        if (handles.delete(handle)) { clearTimeout(handle); clearInterval(handle); }
    }
    function close() {
        closed = true;
        Array.from(handles).forEach(clear);
    }
    return {later,every,clear,close,size:()=>handles.size,closed:()=>closed};
}
module.exports={create};
