'use strict';
// Host-side syntax/import audit only. The production MGU runs Node 8.16.2.
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');
const acorn = require('internal/deps/acorn/acorn/dist/acorn');

const root = path.resolve(process.argv[2]);
const external = new Set(['events', 'fs', 'https', 'net', 'path', 'url', 'util', 'zlib',
    'someip', 'oap-sdk']);
const postNode8 = new Set(['fromEntries', 'allSettled', 'replaceAll', 'matchAll', 'flatMap',
    'bigint', 'rmSync', 'promises', 'structuredClone']);

function walk(dir) {
    const files = [];
    for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) files.push(...walk(full));
        else if (entry.name.endsWith('.js')) files.push(full);
    }
    return files;
}
function visit(node, fn) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
        for (const value of node) visit(value, fn);
        return;
    }
    if (typeof node.type === 'string') fn(node);
    for (const key of Object.keys(node)) {
        if (key !== 'loc') visit(node[key], fn);
    }
}

let count = 0;
let relativeCount = 0;
const imports = new Set();
for (const file of walk(root)) {
    const source = fs.readFileSync(file, 'utf8');
    let tree;
    try { tree = acorn.parse(source, {ecmaVersion: 2017, allowHashBang: true, locations: true}); }
    catch (e) { throw new Error(path.relative(root,file)+' violates the Store ES2017 syntax gate. '+e.message); }
    count++;
    visit(tree, node => {
        if (node.type === 'CallExpression' && node.callee.type === 'Identifier' &&
            node.callee.name === 'require' && node.arguments[0] &&
            node.arguments[0].type === 'Literal' && typeof node.arguments[0].value === 'string') {
            const name = node.arguments[0].value;
            if (name.startsWith('.')) {
                require.resolve(path.resolve(path.dirname(file), name));
                relativeCount++;
            } else {
                assert(external.has(name), 'Unknown runtime import: ' + name);
                imports.add(name);
            }
        }
        if (node.type === 'MemberExpression' && !node.computed && node.property.type === 'Identifier' &&
            postNode8.has(node.property.name)) {
            throw new Error('Review potentially newer runtime API: ' + file + ':' + node.loc.start.line);
        }
    });
}

// The previous Unicode property escape prevented module parsing even with
// English selected. Exercise case folding and acronym preservation in Spanish.
const locale = {language: 'es', strings: {
    'Temperature': 'Temperatura', 'Tuning': 'Ajuste', 'Engine': 'Motor',
    'Display': 'HUD', 'Menu': 'Menú', 'Speed': 'Velocidad'
}};
const moduleObject = {exports: {}};
vm.runInNewContext(fs.readFileSync(path.join(root,'kit/i18n.js'),'utf8'), {
    module: moduleObject, require: name => {
        assert.equal(name, './locale.json');
        return locale;
    }
});
const t = moduleObject.exports.t;
assert.strictEqual(t('temperature'), 'temperatura');
assert.strictEqual(t('TEMPERATURE'), 'TEMPERATURA');
assert.strictEqual(t('display'), 'HUD');
assert.strictEqual(t('menu'), 'menú');
assert.strictEqual(t('speed'), 'velocidad');
console.log(count + ' production JS modules parsed as ES2017; ' + relativeCount +
    ' local require references resolved. Platform imports: ' + [...imports].sort().join(', '));
console.log('Spanish localization case and acronym checks passed.');
