import {compare,merge,validate} from './preset-merge.js';
export function installUpdater(root,getSettings,saveSettings,refreshPanel){
 const tabs=root.querySelector('.cpb-tabs'), tab=document.createElement('button');
 tab.type='button';tab.className='menu_button';tab.dataset.cpbTab='update';tab.textContent='预设更新';tab.setAttribute('aria-selected','false');tabs.append(tab);
 const panel=document.createElement('div');panel.className='cpb-tab-panel';panel.dataset.cpbPanel='update';panel.hidden=true;
 panel.innerHTML='<label class="cpb-field">当前预设<select class="text_pole" data-u="name"></select></label><label class="cpb-field">更新方式<select class="text_pole" data-u="mode"><option value="smart">智能更新</option><option value="full">完整替换（不保留锁定内容）</option></select></label><label class="cpb-field">导入新版 JSON<input type="file" accept=".json,application/json" data-u="file"></label><label class="cpb-field">另存名称（留空原地更新）<input class="text_pole" data-u="as"></label><div data-u="rows"></div><div class="cpb-actions"><button class="menu_button" data-u="apply" disabled>确认更新</button><button class="menu_button" data-u="undo">恢复最近备份</button></div><div class="cpb-muted" data-u="status" aria-live="polite"></div>';
 root.querySelector('[data-cpb-panel="theme"]').after(panel);
 const q=k=>panel.querySelector('[data-u="'+k+'"]'), ctx=()=>SillyTavern.getContext(), manager=()=>ctx().getPresetManager?.('openai');
 const copy=x=>JSON.parse(JSON.stringify(x));
 let old=null,next=null,rows=[],selected=new Set(),busy=false,revision=0;
 const msg=s=>q('status').textContent=s;
 const state=()=>{const s=getSettings();s.presetUpdater??={locks:[],backups:[]};return s.presetUpdater;};
 const locks=()=>state().locks.filter(x=>x.name===q('name').value).map(x=>x.id);
 function read(name){const m=manager();if(!m?.getCompletionPresetByName||!m?.savePreset)throw Error('当前酒馆版本不支持预设更新');const p=m.getCompletionPresetByName(name);return validate(copy(p));}
 function render(){
 q('rows').replaceChildren();const protectedIds=locks();
 for(const r of rows){
 const line=document.createElement('div');line.className='cpb-row';line.style.flexWrap='wrap';
 const check=document.createElement('input');check.type='checkbox';check.checked=selected.has(r.id)&&!protectedIds.includes(r.id);check.disabled=busy||protectedIds.includes(r.id)||!['new','changed'].includes(r.type)||q('mode').value==='full';
 check.onchange=()=>{if(check.checked)selected.add(r.id);else selected.delete(r.id);};
 const detail=document.createElement('details');detail.className='cpb-row-body';detail.style.minWidth='0';
 const title=document.createElement('summary');title.textContent=(r.after?.name||r.before?.name||r.id)+' · '+({new:'新增',changed:'修改',same:'一致',local:'仅本地'}[r.type])+(r.enabled?' · 已开启':'');detail.append(title);
 for(const [label,p] of [['当前',r.before],['新版',r.after]]){const pre=document.createElement('pre');pre.style.whiteSpace='pre-wrap';pre.style.overflowWrap='anywhere';pre.style.font='inherit';pre.textContent=label+'：\n'+(p?JSON.stringify(p,null,2):'无');detail.append(pre);}
 const lock=document.createElement('button');lock.className='menu_button';lock.type='button';lock.textContent=protectedIds.includes(r.id)?'🔒':'🔓';lock.disabled=busy||!r.before;lock.title='切换条目保护';lock.onclick=()=>{const s=state(),name=q('name').value;if(protectedIds.includes(r.id))s.locks=s.locks.filter(x=>!(x.name===name&&x.id===r.id));else{s.locks.push({name,id:r.id});selected.delete(r.id);}saveSettings();render();};
 line.append(check,detail,lock);q('rows').append(line);
 }
 q('apply').disabled=busy||!old||!next;
 }
 function load(){old=null;rows=[];selected.clear();try{old=read(q('name').value);rows=next?compare(old,next):old.prompts.map(p=>({id:p.identifier,before:p,after:p,type:'same',enabled:false}));selected=new Set(rows.filter(r=>r.type==='new'||r.type==='changed'&&r.enabled).map(r=>r.id));msg(next?'请确认更新条目':'可提前锁定条目，再导入新版');}catch(e){msg(e.message);}render();}
 function refresh(){const m=manager(),name=q('name').value;q('name').replaceChildren();for(const n of m?.getAllPresets?.()||[])q('name').add(new Option(n,n));q('name').value=[...q('name').options].some(x=>x.value===name)?name:m?.getSelectedPresetName?.()||'';load();}
 tab.addEventListener('click',refresh);q('name').onchange=load;q('mode').onchange=render;
 q('file').onchange=async()=>{const rev=++revision;next=null;try{const f=q('file').files[0];if(!f){load();return;}const data=validate(JSON.parse(await f.text()));if(rev!==revision)return;next=data;load();}catch(e){if(rev===revision){load();msg(e.message);}}};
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
