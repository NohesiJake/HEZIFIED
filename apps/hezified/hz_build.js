'use strict';
// The Store orders numeric versions. Reserve a separate immutable support
// label for each testing tree. Never relabel an archived session.
function label(spec) {
    if(spec.version==='0.5.4' && spec.buildRevision==='0.5.4')return '0.5.4-DEV06';
    if(spec.version==='0.5.3' && spec.buildRevision==='0.5.3')return '0.5.3-DEV05';
    if(spec.version==='0.5.2' && spec.buildRevision==='0.5.2')return '0.5.2-DEV04';
    if(spec.version==='0.5.1' && spec.buildRevision==='0.5.1')return '0.5.1-DEV03';
    if(spec.version==='0.5.0' && spec.buildRevision==='0.5.0')return '0.5.0-DEV02';
    return spec.version==='0.4.2' && spec.buildRevision==='0.4.2'?'0.4.2-R02-LAB':spec.buildRevision;
}
module.exports={label};
