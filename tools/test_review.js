'use strict';
// Run only on local files produced by tools/review.py. No browser, DOM library or network.
const fs=require('fs'),vm=require('vm'),assert=require('assert');
for(const filename of process.argv.slice(2)){
    const html=fs.readFileSync(filename,'utf8');
    const body=html.split('<script>')[1].split('</script>')[0];
    let total=0;
    function node(tag){
        return {tag,style:{},value:'',children:[],classList:{toggle(){}},
            append(...nodes){
                for(const n of nodes) {
                    if(n.tag==='option'&&!this.value)this.value=n.value;
                    if(n.tag==='img'){
                        assert(n.src.startsWith('data:image/png;base64,iVBORw0KGgo'));
                        assert(n.src.length>500 && n.alt);
                        total++;
                    }
                }
                this.children.push(...nodes);
            },replaceChildren(){this.children=[];}};
    }
    const elements={};
    for(const [,key] of html.matchAll(/ id="([a-zA-Z]+)"/g))elements[key]=node(key);
    vm.runInNewContext(body,{document:{getElementById:k=>elements[k],createElement:node}},{timeout:30000});
    const {surface,scene,tabs,other,all,grid}=elements;
    const compare=html.includes('<title>HEZIFIED · Before and after</title>');
    const count=tabs.children.length;
    assert(compare?[5,8,10,12].includes(count):count===12);
    if(!compare){
        // Performance presets are exclusive to this offline gallery. Production
        // startup and an expired reading are captured by the head-unit stub.
        assert(html.includes('Offline simulation'),'Synthetic gallery must identify its source');
        for(const layout of ['racepro','twinpro']){
            const example=other.children.find(n=>n.value===layout+'-demo');
            assert(example && /42\.5 PSI demo/i.test(example.textContent),'Missing synthetic pressure preset');
        }
        const active=tabs.children.filter(b=>b.className==='active');
        assert.equal(active.length,1);
        assert.equal(active[0].textContent,'RACE PRO');
        assert(tabs.children.some(b=>b.textContent==='TWIN PRO'));
        assert(elements.label.textContent.includes('RACE PRO'));
        for(const id of ['racepro','twinpro'])for(const color of ['crimson','purple','green','white','orange','pink'])
            assert(other.children.some(n=>n.value===id+'-'+color&&n.textContent),id+'-'+color);
        for(const key of ['racepro-phantom','racepro-yellow','racepro-sweep',
            'twinpro-phantom','twinpro-yellow','twinpro-sweep','developer-support','debug-report',
            'startup-frame','dashboard-no-data'])
            assert(other.children.some(n=>n.value===key&&n.textContent),key);
    }
    assert(compare?[6,10].includes(surface.children.length):surface.children.length===15);
    for(const s of surface.children){
        surface.value=s.value;surface.onchange();
        if(s.value==='other'){
            assert(other.children.length>10);
            for(const o of other.children){other.value=o.value;other.onchange();assert.equal(grid.children.length,1);}
            continue;
        }
        for(const t of tabs.children){t.onclick();assert.equal(grid.children.length,compare?2:1);}
        if(compare){for(const v of scene.children){scene.value=v.value;scene.onchange();assert.equal(grid.children.length,2);}continue;}
        all.onclick();
        for(const v of scene.disabled?[scene.children[0]]:scene.children){
            scene.value=v.value;scene.onchange();assert.equal(grid.children.length,count);
        }
        all.onclick();
    }
    console.log(filename,total,'image placements checked');
}
