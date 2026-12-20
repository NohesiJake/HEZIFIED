'use strict';
/** Synthetic demo inputs. These never establish vehicle availability. */
class Demo {
    constructor() { this.t0 = Date.now(); this.red = 7000; }
    /** The redline the pulls rev to (7000 = the petrol drive). */
    setRedline(rpm) { this.red = rpm; }
    sample() {
        const t = (Date.now() - this.t0) / 1000;
        const cyc = t % 24;                                   // 24 s lap
        const pull = cyc < 9 ? cyc / 9 : cyc < 12 ? 1 - (cyc - 9) / 3 : 0.25 + 0.15 * Math.sin(cyc);
        const gear = Math.floor((cyc < 9 ? cyc : 9) / 2.2) % 4;
        const rpm = 1500 + ((pull * 4 + gear * 0.7) % 1) * (this.red - 1400) * Math.max(0.4, pull);
        const warm = Math.min(1, t / 240);
        const torque = Math.round(120 + pull * 640);
        return {
            lambda: 1.0 - 0.19 * pull + 0.01 * Math.sin(t * 4), throttle: cyc < 9 ? 100 * Math.min(1, pull * 1.4) : cyc < 12 ? 0 : 18 + 6 * Math.sin(t),
            rpm, torque, speed: 40 + pull * 160 + 10 * Math.sin(t / 5),
            coolant: 70 + 22 * warm + 2 * Math.sin(t / 40), oil: 60 + 50 * warm + 6 * pull, egs: 47 + 38 * warm + 4 * pull,
            ambient: 17.5 + 0.5 * Math.sin(t / 90),
            iat: 24 + 14 * warm + 12 * pull, hpfp: 45 + 290 * pull + 10 * Math.sin(t), lpfp: 5.4 - 0.9 * pull + 0.05 * Math.sin(t * 2),
            timing: 14 + 18 * (1 - pull) - 6 * pull + Math.sin(t * 2),
            boostTarget: Math.max(0, pull * 1.75 - 0.1), boostActual: Math.max(0, pull * 1.7 - 0.15 + 0.05 * Math.sin(t * 3)),
            misfire: [0, 0, t > 30 ? 1 : 0, 0, 0, 0],
            gear: gear + 1, gearMode: pull > 0.9 ? 'S' : 'D',
        };
    }
}
module.exports = Demo;
