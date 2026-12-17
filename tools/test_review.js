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
    assert(tabs.children.length===8 || compare&&tabs.children.length===5);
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
            scene.value=v.value;scene.onchange();assert.equal(grid.children.length,8);
        }
        all.onclick();
    }
    console.log(filename,total,'image placements checked');
}
