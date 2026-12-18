'use strict';
// Consume only the in-process discovery result. No identifiers, raw module
// responses, transport calls, retries or side effects on page entry.
function summary(cabin,known) {
    const lights=cabin&&cabin.lights;
    const seen=lights&&Array.isArray(lights.lights)?lights.lights:[];
    const list=seen.length?seen:Array.isArray(known)?known:[];
    const items=list.filter(l=>l&&typeof l==='object'&&!Array.isArray(l));
    const groups=items.filter(l=>l.blind===true).length;
    const n=items.length-groups,lower=items.filter(l=>l.part==='lower'&&!l.blind).length;
    const count=items.length?(seen.length&&cabin.found?'Session':'Saved')+'   '+n+' modules  /  '+groups+' groups'+(lower?'  /  '+lower+' lower':''):
        'No results yet. Support unknown.';
    let state='Not checked this session';
    if(cabin&&(cabin.finding||cabin.starting))state='Checking light availability';
    else if(lights&&lights.held)state='Paused for another operation';
    else if(lights&&lights.readFail)state='Read unavailable. Results may be saved.';
    else if(lights&&lights.error)state='Incomplete response. Support unknown.';
    else if(cabin&&cabin.found)state=seen.length?(groups?'Group control only. Details unknown.':'Light modules reported'):'No answer. Support unknown.';
    return {count,state};
}
module.exports={summary};
