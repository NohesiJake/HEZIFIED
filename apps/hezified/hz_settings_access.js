'use strict';
// Explain why presentation changes cannot persist. Keep activation,
// stationary and page-lifetime checks with the callers that own them.
function lock(st) {
    if (st.readFailure) return 'Saved settings unreadable. Changes locked.';
    if (st.memoryOnly) return 'Temporary settings. Saving is off.';
    return '';
}
module.exports = {lock};
