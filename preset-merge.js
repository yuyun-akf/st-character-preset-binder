// Pure merge engine for Chat Completion presets.
const clone = x => JSON.parse(JSON.stringify(x));
const canonical = x => Array.isArray(x) ? x.map(canonical) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])) : x;
const equal = (a,b) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));
export function validate(p) {
 if (!p || !Array.isArray(p.prompts) || !Array.isArray(p.prompt_order)) throw new Error('不是有效的聊天补全预设');
 const ids = new Set();
 for(const x of p.prompts) { if(!x || typeof x.identifier !== 'string' || !x.identifier || ids.has(x.identifier)) throw new Error('提示词标识符缺失或重复'); ids.add(x.identifier); }
 const groups = new Set();
 for(const g of p.prompt_order) { if(!g || g.character_id == null || groups.has(String(g.character_id)) || !Array.isArray(g.order)) throw new Error('无效的提示词排序'); groups.add(String(g.character_id)); const seen=new Set(); for(const x of g.order) {if(!x || typeof x.identifier !== 'string' || seen.has(x.identifier)) throw new Error('排序标识符无效或重复'); seen.add(x.identifier);} }
 return p;
}
export function compare(old,next) {
 validate(old);validate(next);
 const a=new Map(old.prompts.map(x=>[x.identifier,x])), b=new Map(next.prompts.map(x=>[x.identifier,x]));
 return [...new Set([...a.keys(),...b.keys()])].map(id=>{
 const before=a.get(id),after=b.get(id);
 const enabled=old.prompt_order.some(g=>g.order.some(x=>x.identifier===id && x.enabled===true));
 return {id,before,after,enabled,type:!before?'new':!after?'local':equal(before,after)?'same':'changed'};
 });
}
function insertRelative(order, item, reference) {
 const pos=reference.findIndex(x=>x.identifier===item.identifier);
 for(let i=pos-1;i>=0;i--){const at=order.findIndex(x=>x.identifier===reference[i].identifier);if(at>=0){order.splice(at+1,0,clone(item));return;}}
 for(let i=pos+1;i<reference.length;i++){const at=order.findIndex(x=>x.identifier===reference[i].identifier);if(at>=0){order.splice(at,0,clone(item));return;}}
 order.push(clone(item));
}
export function merge(old,next,selected,locked=[]) {
 const rows=compare(old,next), result=clone(old), chosen=new Set(selected), protectedIds=new Set(locked);
 const accepted=new Set(rows.filter(r=>chosen.has(r.id)&&!protectedIds.has(r.id)&&['new','changed'].includes(r.type)).map(r=>r.id));
 const additions=new Set(rows.filter(r=>r.type==='new'&&accepted.has(r.id)).map(r=>r.id));
 result.prompts=result.prompts.map(x=>accepted.has(x.identifier)?clone(next.prompts.find(y=>y.identifier===x.identifier)):x);
 for(const x of next.prompts) if(additions.has(x.identifier)) insertRelative(result.prompts,x,next.prompts);
 for(const g of next.prompt_order){
 let target=result.prompt_order.find(x=>String(x.character_id)===String(g.character_id));
 if(!target){continue;}
 for(const x of g.order) if(additions.has(x.identifier)&&!target.order.some(y=>y.identifier===x.identifier)) insertRelative(target.order,x,g.order);
 }
 return validate(result);
}
