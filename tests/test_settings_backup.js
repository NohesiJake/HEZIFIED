'use strict';
// Offline only. Hostile saved-settings inputs against the staged Settings class: the original file is never
// altered, HEZIFIED stays inactive and writes stay locked, and a failed backup copy cannot leave a partial file
// that permanently occupies one of the three bounded backup slots. No SDK, vehicle or renderer calls.
const assert = require('assert'), fs = require('fs'), path = require('path'), os = require('os');
process.env.MGU_RENDERER = 'software';
const { headUnit } = require('../kit/tools/hu-stub');
const stage = path.resolve(process.argv[2] || 'dist/hezified');
const Session = require(path.join(stage, 'source/javascript/kit/hezified_session'));

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hezified-settings-backup-'));
const hu = headUnit(stage, { dataDir: dir, production: true });
const Settings = hu.settings.constructor, schema = hu.spec.settings;
const file = path.join(dir, 'settings.json'), copy = (n) => file + '.damaged' + (n ? '.' + n : '');
const clean = () => { for (const n of fs.readdirSync(dir)) fs.rmSync(path.join(dir, n), { recursive: true, force: true }); };
const listing = () => fs.readdirSync(dir).sort();
const originalWrite = fs.writeFileSync;

function load(bytes) {
    if (bytes !== null) fs.writeFileSync(file, bytes);
    const s = new Settings(schema);
    return { s, guard: Session.choose(s) };
}
/** A full volume: the copy is created and partly written, then the write fails. */
function fullDisk(keep) {
    fs.writeFileSync = (dest, data, opt) => {
        if (typeof dest === 'number' || String(dest).includes('.damaged')) {
            originalWrite(dest, Buffer.from(data).subarray(0, keep), opt);
            throw Object.assign(new Error('no space left on device'), { code: 'ENOSPC' });
        }
        return originalWrite(dest, data, opt);
    };
}
try {
    clean();
    const bom=Buffer.from('\ufeff{"hud":"on"}'), recovered=load(bom);
    assert(!recovered.s.readFailure && recovered.s.values.hud==='on' && recovered.s.get('hud')==='off');
    assert.deepStrictEqual(fs.readFileSync(file),bom);
    clean();
    const {s: prefs}=load('\ufeff{"tempUnit":"c","playLayout":"apex","advanced":true}');
    assert(!prefs.readFailure && prefs.get('tempUnit')==='c' && prefs.get('playLayout')==='apex');
    prefs.set('tempUnit','f','user');
    for(let i=0;i<13;i++)prefs.set('advanced',i%2===1,'user');
    prefs.set('hezifiedActive',false,'user');
    assert.deepStrictEqual(prefs.history().map(e=>e.changes.map(c=>c.key)),[['tempUnit']]);
    prefs.restore(0);
    assert.equal(prefs.get('tempUnit'),'c');
    assert.strictEqual(prefs.get('advanced'),false);
    assert.strictEqual(prefs.get('hezifiedActive'),false);
    assert.strictEqual(load(null).s.get('advanced'),false);
    const before=fs.readFileSync(file), write=Settings.writeWhole;
    try {
        Settings.writeWhole=(dest,data)=>{if(dest===file)throw Error('synthetic full disk');return write(dest,data);};
        prefs.set('advanced',true,'user');
        assert.strictEqual(prefs.writeFailure,true);
        assert.deepStrictEqual(fs.readFileSync(file),before);
    } finally { Settings.writeWhole=write; }
    prefs.set('playLayout','trace','user');
    assert.strictEqual(prefs.writeFailure,false);
    assert.strictEqual(load(null).s.get('playLayout'),'trace');
    clean();
    const limited=load('{"mixNow":1e308,"mixTarget":-2}').s;
    assert(limited.invalidSettings && limited.get('mixNow')===10 && limited.get('mixTarget')===30);
    const goodHistory={before:{tempUnit:'f'},changes:[{key:'tempUnit'}],by:'user'};
    fs.writeFileSync(limited.histFile,'\ufeff'+JSON.stringify([goodHistory,{...goodHistory,by:{}}]));
    assert.equal(limited.history().length,1);
    assert(['mixNow','mixTarget'].includes(limited.invalidCurrentKey));
    const historyOnly=load('{}').s;
    const snapshots=Array.from({length:10},()=>goodHistory);
    snapshots[9]={...goodHistory,before:{tempUnit:'invalid'}};
    const bytes=JSON.stringify(snapshots);
    fs.writeFileSync(historyOnly.histFile,bytes);
    assert.equal(historyOnly.history().length,10);
    assert.equal(historyOnly.invalidHistoryKey,'tempUnit');
    assert(!historyOnly.invalidCurrentKey);
    assert.equal(fs.readFileSync(historyOnly.histFile,'utf8'),bytes);
    try {
        Settings.writeWhole=(dest,data)=>{if(dest===historyOnly.histFile)throw Error('synthetic');return write(dest,data);};
        historyOnly.set('tempUnit','c','user');
        assert(historyOnly.historyFailure && !historyOnly.writeFailure);
        assert.equal(fs.readFileSync(historyOnly.histFile,'utf8'),bytes);
    } finally { Settings.writeWhole=write; }
    const original=fs.readFileSync(file);
    for (const method of ['writeSync','fsyncSync','renameSync']) {
        const originalMethod=fs[method];
        try {
            fs[method]=()=>{throw new Error('synthetic failure');};
            assert.throws(()=>Settings.writeWhole(file,'{}'),/synthetic failure/);
        } finally { fs[method]=originalMethod; }
        assert(!listing().some(n=>n.endsWith('.tmp')));
        assert.deepStrictEqual(fs.readFileSync(file),original);
    }
    fs.truncateSync(file,4*1024*1024+1);
    assert(load(null).s.readFailure);
    assert.equal(fs.statSync(file).size,4*1024*1024+1);
    clean();
    // ---- inputs that must be kept byte-for-byte and start HEZIFIED inactive
    const hostile = {
        doubleBom: Buffer.from('\ufeff\ufeff{}'), empty: Buffer.alloc(0), nul: Buffer.alloc(64), truncated: Buffer.from('{"hud":"on","playLay'),
        array: Buffer.from('[]'), number: Buffer.from('5'), string: Buffer.from('"x"'), literalNull: Buffer.from('null'),
        malformedBom: Buffer.from('\ufeff{"hud":'),
        latin1: Buffer.concat([Buffer.from('{"note":"'), Buffer.from([0xE9]), Buffer.from('"}')]),
    };
    for (const [name, bytes] of Object.entries(hostile)) {
        clean();
        const { s, guard } = load(bytes);
        assert(s.readFailure, name + ' must count as damaged');
        assert(!guard.active(), name + ': HEZIFIED must stay inactive');
        assert(s.backupSaved, name + ': a backup should be possible');
        assert.deepStrictEqual(fs.readFileSync(file), bytes, name + ': the original must be untouched');
        assert.deepStrictEqual(fs.readFileSync(copy(0)), bytes, name + ': the backup must match');
        s.set('hezifiedActive', true, 'user'); s.set('hud', 'on', 'user'); s.resetDefaults();
        assert.deepStrictEqual(fs.readFileSync(file), bytes, name + ': a locked change must not write');
        assert(!listing().some((n) => /\.tmp$/.test(n)), name + ': no temporary file may be left');
        // a restart with the same bytes reuses the identical backup instead of consuming another slot
        const again = new Settings(schema);
        assert(again.readFailure && again.backupSaved);
        assert.deepStrictEqual(listing(), ['settings.json', 'settings.json.damaged']);
    }

    // ---- a missing file is a first install, not damage
    clean();
    {
        const { s, guard } = load(null);
        assert(!s.readFailure && guard.active(), 'production default starts active on a first install');
        assert.deepStrictEqual(listing(), []);
    }

    // ---- valid JSON with invalid values is normalised, not treated as unreadable, and never starts active
    clean();
    {
        const { s, guard } = load(Buffer.from('{"hezifiedActive":"yes","hud":5}'));
        assert(!s.readFailure && s.invalidSettings && !guard.active());
        assert.deepStrictEqual(listing(), ['settings.json']);
    }

    // ---- a directory where the file belongs, or a file that cannot be read
    clean();
    fs.mkdirSync(file);
    {
        const { s, guard } = load(null);
        assert(s.readFailure && !s.backupSaved && !guard.active());
        assert(fs.statSync(file).isDirectory());
        assert.deepStrictEqual(listing(), ['settings.json']);
    }

    // ---- a failed copy leaves nothing behind, so the next restart can still make a backup
    clean();
    fullDisk(2);
    try {
        for (let i = 0; i < 4; i++) {
            const { s } = load(Buffer.from('{bad'));
            assert(s.readFailure && !s.backupSaved);
            assert.deepStrictEqual(listing(), ['settings.json'], 'a partial backup must be removed (restart ' + i + ')');
        }
    } finally { fs.writeFileSync = originalWrite; }
    {
        const { s } = load(Buffer.from('{bad'));
        assert(s.readFailure && s.backupSaved, 'space is back: the backup must now succeed');
        assert.deepStrictEqual(fs.readFileSync(copy(0)), Buffer.from('{bad'));
    }

    // An open failure must not unlink a backup created by another writer.
    clean();
    const open = fs.openSync;
    try {
        fs.openSync = (dest, flags, mode) => {
            if (dest === copy(0) && flags === 'wx') {
                originalWrite(dest, 'existing backup');
                throw Object.assign(new Error('read only'), {code:'EROFS'});
            }
            return open(dest, flags, mode);
        };
        const {s} = load(Buffer.from('{broken'));
        assert(s.readFailure && !s.backupSaved);
        assert.equal(fs.readFileSync(copy(0),'utf8'),'existing backup');
    } finally { fs.openSync = open; }
    // ---- an existing, different backup is never replaced or removed by a failed attempt for newer damage
    clean();
    originalWrite(file, '{first');
    new Settings(schema);
    assert.deepStrictEqual(fs.readFileSync(copy(0)), Buffer.from('{first'));
    originalWrite(file, '{second');
    fullDisk(3);
    try {
        const s = new Settings(schema);
        assert(s.readFailure && !s.backupSaved);
    } finally { fs.writeFileSync = originalWrite; }
    assert.deepStrictEqual(fs.readFileSync(copy(0)), Buffer.from('{first'), 'the older backup must survive');
    assert.deepStrictEqual(listing(), ['settings.json', 'settings.json.damaged']);
    assert.deepStrictEqual(fs.readFileSync(file), Buffer.from('{second'));
    console.log('Damaged settings kept byte-identical, bounded backups, failed copies cleaned up and restarts idempotent passed.');
} finally {
    fs.writeFileSync = originalWrite;
    fs.rmSync(dir, { recursive: true, force: true });
}
