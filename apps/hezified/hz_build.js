'use strict';
// The Store orders numeric versions. Reserve a separate immutable support
// label for each testing tree. Never relabel an archived session.
function label(spec) {
    if(spec.version==='0.5.0' && spec.buildRevision==='0.5.0')return '0.5.0-DEV01';
    return spec.version==='0.4.2' && spec.buildRevision==='0.4.2'?'0.4.2-R02-LAB':spec.buildRevision;
}
module.exports={label};
