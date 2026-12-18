'use strict';
// The shared controller is pinned. Substitute the no-I/O, unknown-state
// adapter at both initial selection and refresh. Never change the registry,
// real adapter gating or the in-flight factory hand-back path.
const base = require('./controller');
const { Simulated, Unavailable } = require('./adapters');
class Controller extends base.Controller {
    set adapter(value) { this._selected = value === Simulated ? Unavailable : value; }
    get adapter() { return this._selected; }
    async setMode(mode) {
        if (!this.armedSetting && !(this.real && mode === 'OEM')) return this.state;
        return super.setMode(mode);
    }
    async setTune(kind, value) {
        if (!this.armedSetting) return this.tune;
        return super.setTune(kind, value);
    }
}
module.exports = { Controller, REFRESH_KEYS: base.REFRESH_KEYS };
