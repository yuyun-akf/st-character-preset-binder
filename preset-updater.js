import {compare,merge,validate} from './preset-merge.js';
export function installUpdater(root,getSettings,saveSettings,refreshPanel){
 const tabs=root.querySelector('.cpb-tabs'), tab=document.createElement('button');
 tab.type='button';tab.className='menu_button';tab.dataset.cpbTab='update';tab.textContent='预设更新';tab.setAttribute('aria-selected','false');tabs.append(tab);
 const panel=document.createElement('div');panel.className='cpb-tab-panel';panel.dataset.cpbPanel='update';panel.hidden=true;
 panel.innerHTML='<label class="cpb-field">当前预设<select class="text_pole" data-u="name"></select></label><label class="cpb-field">更新方式<select class="text_pole" data-u="mode"><option value="smart">智能更新</option><option value="full">完整替换（不保留锁定内容）</option></select></label><label class="cpb-field">导入新版 JSON<input type="file" accept=".json,application/json" data-u="file"></label><label class="cpb-field">另存名称（留空原地更新）<input class="text_pole" data-u="as"></label><div class="cpb-u-nav" data-u="nav" hidden></div><div class="cpb-u-tools" data-u="tools" hidden></div><div class="cpb-u-list" data-u="rows"></div><div class="cpb-actions"><button class="menu_button" data-u="apply" disabled>确认更新</button><button class="menu_button" data-u="undo">恢复最近备份</button></div><div class="cpb-muted" data-u="status" aria-live="polite"></div>';
 root.querySelector('[data-cpb-panel="theme"]').after(panel);
 const q=k=>panel.querySelector('[data-u="'+k+'"]'), ctx=()=>SillyTavern.getContext(), manager=()=>ctx().getPresetManager?.('openai');
 const copy=x=>JSON.parse(JSON.stringify(x));
 let old=null,next=null,rows=[],selected=new Set(),busy=false,revision=0,category="changed";
 const msg=s=>q('status').textContent=s;
 const state=()=>{const s=getSettings();s.presetUpdater??={locks:[],backups:[]};return s.presetUpdater;};
 const locks=()=>state().locks.filter(x=>x.name===q('name').value).map(x=>x.id);
 function read(name){const m=manager();if(!m?.getCompletionPresetByName||!m?.savePreset)throw Error('当前酒馆版本不支持预设更新');const p=m.getCompletionPresetByName(name);return validate(copy(p));}
 function el(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
 function render(){
 const protectedIds=locks(), nav=q('nav'), tools=q('tools'), list=q('rows');
 nav.replaceChildren();tools.replaceChildren();list.replaceChildren();nav.hidden=!next;tools.hidden=!next;
 const groups=[['same','无变化条目'],['changed','有变化条目'],['new','新增条目']];
 const groupOf=r=>r.type==='local'?'changed':r.type;
 const visible=next?rows.filter(r=>groupOf(r)===category):rows;
 if(next){
 for(const [key,label] of groups){const b=el('button','menu_button cpb-u-tab',label+' '+rows.filter(r=>groupOf(r)===key).length);b.type='button';b.setAttribute('aria-selected',String(category===key));b.onclick=()=>{category=key;render();};nav.append(b);}
 const eligible=visible.filter(r=>['new','changed'].includes(r.type)&&!protectedIds.includes(r.id));
 const count=el('span','cpb-muted','已选 '+rows.filter(r=>selected.has(r.id)&&!protectedIds.includes(r.id)).length+' 项');
 tools.append(count);
 for(const [label,on] of [['全选本栏',true],['取消本栏',false]]){const b=el('button','menu_button',label);b.type='button';b.disabled=busy||!eligible.length||q('mode').value==='full';b.onclick=()=>{for(const r of eligible)on?selected.add(r.id):selected.delete(r.id);render();};tools.append(b);}
 }
 for(const r of visible){
 const line=el('div','cpb-u-item'), head=el('div','cpb-u-head');
 const check=el('input');check.type='checkbox';check.checked=selected.has(r.id)&&!protectedIds.includes(r.id);check.disabled=busy||protectedIds.includes(r.id)||!['new','changed'].includes(r.type)||q('mode').value==='full';check.setAttribute('aria-label','选择更新 '+(r.after?.name||r.before?.name||r.id));check.onchange=()=>{check.checked?selected.add(r.id):selected.delete(r.id);const count=tools.querySelector('span');if(count)count.textContent='已选 '+rows.filter(x=>selected.has(x.id)&&!protectedIds.includes(x.id)).length+' 项';};
 const toggle=el('button','cpb-u-title');toggle.type='button';toggle.setAttribute('aria-expanded','false');toggle.append(el('span','cpb-u-name',r.after?.name||r.before?.name||r.id),el('span','cpb-u-meta',({new:'新增',changed:'内容或属性修改',same:'无变化',local:'仅本地 · 保留'}[r.type])+(r.enabled?' · 已开启':'')));
 const lock=el('button','menu_button cpb-u-lock',protectedIds.includes(r.id)?'🔒':'🔓');lock.type='button';lock.disabled=busy||!r.before;lock.title='切换条目保护';lock.setAttribute('aria-pressed',String(protectedIds.includes(r.id)));lock.onclick=()=>{const s=state(),name=q('name').value;if(protectedIds.includes(r.id))s.locks=s.locks.filter(x=>!(x.name===name&&x.id===r.id));else{s.locks.push({name,id:r.id});selected.delete(r.id);}saveSettings();render();};
 const body=el('div','cpb-u-detail');body.hidden=true;
 const versions=r.type==='same'?[['条目内容',r.before]]:r.type==='new'?[['新增内容',r.after]]:r.type==='local'?[['本地内容',r.before]]:[['当前内容',r.before],['新版内容',r.after]];
 for(const [label,p] of versions){const block=el('div','cpb-u-version');block.append(el('div','cpb-u-meta',label),el('div','cpb-u-content',p?.content||'（无正文）'));body.append(block);}
 if(r.before&&r.after&&r.type==='changed'){const keys=[...new Set([...Object.keys(r.before),...Object.keys(r.after)])].filter(k=>k!=='content'&&JSON.stringify(r.before[k])!==JSON.stringify(r.after[k]));if(keys.length){const d=el('details','cpb-u-attributes');d.append(el('summary','','其他属性变化'));for(const k of keys)d.append(el('div','cpb-u-content',k+'：'+JSON.stringify(r.before[k])+' → '+JSON.stringify(r.after[k])));body.append(d);}}
 toggle.onclick=()=>{body.hidden=!body.hidden;toggle.setAttribute('aria-expanded',String(!body.hidden));};
 head.append(check,toggle,lock);line.append(head,body);list.append(line);
 }
 if(!visible.length)list.append(el('div','cpb-muted','本栏暂无条目'));
 q('apply').disabled=busy||!old||!next;
 }
 function load(){old=null;rows=[];selected.clear();try{old=read(q('name').value);rows=next?compare(old,next):old.prompts.map(p=>({id:p.identifier,before:p,after:p,type:'same',enabled:false}));selected=new Set(rows.filter(r=>r.type==='new'||r.type==='changed'&&r.enabled).map(r=>r.id));msg(next?'请确认更新条目':'可提前锁定条目，再导入新版');}catch(e){msg(e.message);}render();}
 function refresh(){const m=manager(),name=q('name').value;q('name').replaceChildren();for(const n of m?.getAllPresets?.()||[])q('name').add(new Option(n,n));q('name').value=[...q('name').options].some(x=>x.value===name)?name:m?.getSelectedPresetName?.()||'';load();}
 tab.addEventListener('click',()=>{if(!old)refresh();});q('name').onchange=load;q('mode').onchange=render;
 q('file').onchange=async()=>{const rev=++revision;next=null;try{const f=q('file').files[0];if(!f){load();return;}const data=validate(JSON.parse(await f.text()));if(rev!==revision)return;next=data;category='changed';load();}catch(e){if(rev===revision){load();msg(e.message);}}};
 async function run(fn){if(busy)return;busy=true;for(const k of ['name','mode','file','as','undo'])q(k).disabled=true;render();try{await fn();}catch(e){msg('操作失败：'+e.message);}finally{busy=false;for(const k of ['name','mode','file','as','undo'])q(k).disabled=false;render();}}
 q('apply').onclick=()=>run(async()=>{
 const m=manager(),name=q('name').value,dest=q('as').value.trim()||name;
 if(!old||!next)return;
 if(JSON.stringify(read(name))!==JSON.stringify(old)){load();throw Error('预设已变化，请重新确认差异');}
 if(dest!==name&&m.getAllPresets().includes(dest))throw Error('另存名称已存在');
 const full=q('mode').value==='full';if(full&&!confirm('完整替换会覆盖所有条目，包括已锁定条目。继续？'))return;
 const result=full?copy(next):merge(old,next,[...selected],locks());
 if(dest===name){state().backups.unshift({name,data:copy(old),time:Date.now()});state().backups=state().backups.slice(0,5);saveSettings();}
 await m.savePreset(dest,result);
 if(dest!==name){for(const id of locks())state().locks.push({name:dest,id});saveSettings();}
 next=null;q('file').value='';q('as').value='';refresh();refreshPanel();msg('已保存：'+dest);
 });
 q('undo').onclick=()=>run(async()=>{const name=q('name').value,b=state().backups.find(x=>x.name===name);if(!b)throw Error('没有此预设的备份');if(!confirm('恢复最近备份并覆盖当前预设？'))return;await manager().savePreset(name,validate(copy(b.data)));next=null;q('file').value='';refresh();refreshPanel();msg('已恢复备份');});
}
