/**
 * EchoSurf — Multi-tab browser interface for terminal tools
 * Made by Shubham (https://github.com/ShubhamDubeyy)
 */
const $=id=>document.getElementById(id);
const E=(t,c,h)=>{const e=document.createElement(t);if(c)e.className=c;if(h)e.innerHTML=h;return e};
const MAX_MSGS=300,MAX_HIST=100;

// ─── State ────────────────────────────────────────────────────────────
const S={
  sock:null, tabs:[], active:null, projects:[], lastPid:null, sbOpen:true
};

// ─── Tab helpers ──────────────────────────────────────────────────────
function atab(){return S.tabs.find(t=>t.id===S.active)}
function tbyid(id){return S.tabs.find(t=>t.id===id)}

function mktab(name,wd){
  return{id:'t'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),
    name:name||'Tab',workdir:wd||'/home/kali',msgs:[],cur:null,ctxt:'',
    diffs:[],hist:[],hi:-1,started:false,running:false,images:[]}
}

// ─── Marked (cached parser) ───────────────────────────────────────────
marked.setOptions({breaks:true,gfm:true});
const mr=new marked.Renderer();
mr.code=function({text,lang}){
  const e=text.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const h=lang&&hljs.getLanguage(lang)?hljs.highlight(text,{language:lang}).value:e;
  return`<div class="cb"><pre><code class="hljs ${lang?'language-'+lang:''}">${h}</code></pre><button class="cc" onclick="cp(this)">Copy</button></div>`};
mr.link=function({href,text}){return`<a href="${href}" target="_blank">${text||href}</a>`};
marked.use({renderer:mr});

// ─── Render ───────────────────────────────────────────────────────────
function rtabs(){
  const b=$('tab-bar'); b.innerHTML='';
  S.tabs.forEach(t=>{
    const cls='tab'+(t.id===S.active?' active':'');
    b.innerHTML+=`<div class="${cls}" data-t="${t.id}" onclick="swtab('${t.id}')">
      <span>${esc(t.name)}</span>${t.running?'<i class="tdot">●</i>':''}
      ${S.tabs.length>1?`<button class="tc" onclick="event.stopPropagation();cltab('${t.id}')">×</button>`:''}</div>`});
}

function rpane(){
  const st=$('tab-stack'); st.innerHTML='';
  S.tabs.forEach(t=>{
    const vis=t.id===S.active;
    const d=E('div','tab-pane'+(vis?'':' hidden'),''); d.id='p-'+t.id;

    const ma=E('div','messages',''); ma.id='m-'+t.id;
    if(t.msgs.length===0){
      ma.innerHTML=`<div class="welcome"><h2>${esc(t.name)}</h2><p>${esc(t.workdir)}</p>
        <div class="shortcuts"><code>Enter</code> send <code>Shift+Enter</code> newline <code>Ctrl+C</code> interrupt <code>↑↓</code> history <code>Ctrl+T</code> tab <code>Ctrl+W</code> close</div></div>`;
    }else{
      const f=document.createDocumentFragment();
      t.msgs.forEach(m=>{const md=E('div','msg '+m.role,'');md.innerHTML=`<div class="msg-body">${m.h}</div>`;f.appendChild(md)});
      ma.appendChild(f);
      if(vis) requestAnimationFrame(()=>ma.scrollTop=ma.scrollHeight);
    }
    d.appendChild(ma);

    const ib=E('div','input-bar','');
    ib.innerHTML=`<div class="input-row"><textarea id="in-${t.id}" placeholder="Message…" rows="1"></textarea><input type="file" id="fu-${t.id}" accept="image/*" multiple style="display:none"><button id="ia-${t.id}" class="img-btn" title="Attach image (Ctrl+Shift+I)">🖼</button><button id="sn-${t.id}" class="send-btn">↑</button></div>`;
    d.appendChild(ib); st.appendChild(d);

    if(vis){setTimeout(()=>{const inp=$('in-'+t.id);if(inp){inp.focus();bind(inp,t);bindImgBtn(t)}},30)}
  });
  rdiffs((atab()||{}).diffs||[]);
}

function updCur(tab){
  const d=$('c-'+tab.id);
  if(!d)return;
  d.innerHTML=`<div class="msg-body">${tab.cur.h}</div>`;
  d.querySelectorAll('pre code:not([data-hl])').forEach(b=>{hljs.highlightElement(b);b.dataset.hl='1'});
  const ma=$('m-'+tab.id);if(ma)ma.scrollTop=ma.scrollHeight;
}

let _diffTimer=null;
function rdiffs(df){
  const b=$('diff-body');
  if(!df||!df.length){b.innerHTML='<div class="diff-empty">No diffs</div>';return}
  let h=''; df.forEach(f=>{h+=`<div class="diff-file"><div class="diff-file-header">${esc(f.hdr)}</div>`;
    f.lines.forEach(l=>{let c='ctx';if(l[0]=='+'&&l[1]!=='+')c='add';else if(l[0]=='-'&&l[1]!=='-')c='del';h+=`<div class="diff-line ${c}">${esc(l)}</div>`});
    h+='</div>'}); b.innerHTML=h;
}

function rprojsel(){
  const s=$('project-select'); s.innerHTML='<option value="">— Projects —</option>';
  S.projects.forEach(p=>s.innerHTML+=`<option value="${p.id}"${p.id===S.lastPid?' selected':''}>📁 ${esc(p.name)}</option>`);
}

function rdiffbtn(){
  const at=atab(),btn=$('btn-toggle-diff');
  btn.style.color=(at&&at.diffs&&at.diffs.length)?'var(--accent)':'';
}

function rsidebar(){
  const el=$('sidebar-list'); if(!el)return;
  const at=atab();
  let h='';
  S.tabs.forEach(t=>{
    const lastMsg=t.msgs.length?t.msgs[t.msgs.length-1]:null;
    const preview=lastMsg?lastMsg.h.replace(/<[^>]+>/g,'').slice(0,60):'New conversation';
    const cls='sidebar-entry'+(t.id===S.active?' active':'');
    h+=`<div class="${cls}" data-tid="${t.id}" onclick="swtab('${t.id}')">
      <span class="sidebar-entry-icon">💬</span>
      <div class="sidebar-entry-info">
        <span class="sidebar-entry-name">${esc(t.name)}</span>
        <span class="sidebar-entry-path">${esc(preview)}</span>
      </div>
      ${t.running?'<span class="sidebar-entry-dot"></span>':''}
      ${S.tabs.length>1?`<button class="sidebar-entry-close" onclick="event.stopPropagation();cltab('${t.id}')" title="Close">×</button>`:''}
    </div>`;
  });
  el.innerHTML=h||'<div style="padding:16px;text-align:center;color:var(--fg3);font-size:12px">No conversations yet</div>';
}

function togsidebar(){
  S.sbOpen=!S.sbOpen;
  const sb=$('sidebar'); if(!sb)return;
  if(S.sbOpen) sb.classList.remove('collapsed');
  else sb.classList.add('collapsed');
}

function rall(){rtabs();rsidebar();rpane();rprojsel();rdiffbtn()}

// ─── Input ────────────────────────────────────────────────────────────
function bind(inp,tab){
  inp.onkeydown=function(e){
    if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();send(tab);return}
    if(e.key==='ArrowUp'&&tab.hist.length){e.preventDefault();
      if(tab.hi===tab.hist.length)tab.hi--;if(tab.hi>0)tab.hi--;inp.value=tab.hist[tab.hi]||'';ar(inp);return}
    if(e.key==='ArrowDown'){e.preventDefault();
      if(tab.hi<tab.hist.length)tab.hi++;inp.value=tab.hi<tab.hist.length?tab.hist[tab.hi]:'';ar(inp);return}
    if(e.key==='c'&&e.ctrlKey){e.preventDefault();S.sock.emit('interrupt',{sid:tab.id});amsg(tab,'system','<em>⏸ Interrupted</em>');fmsg(tab)}
  };
  inp.oninput=()=>ar(inp);ar(inp);
}

// ─── Image handling ────────────────────────────────────────────────────
function bindImgBtn(tab){
  const btn=$('ia-'+tab.id), fu=$('fu-'+tab.id), inp=$('in-'+tab.id);
  if(!btn||!fu||!inp)return;
  btn.onclick=()=>fu.click();
  fu.onchange=()=>{if(fu.files.length){processImgFiles(tab,fu.files);fu.value=''}};
  inp.onpaste=function(e){
    const items=(e.clipboardData||{}).items;
    if(!items)return;
    const files=[];
    for(let i=0;i<items.length;i++){
      const item=items[i];
      if(item.type&&item.type.startsWith('image/')){
        files.push(item.getAsFile());
      }else if(item.kind==='file'){
        const f=item.getAsFile();
        if(f&&f.size>0)files.push(f);
      }
    }
    if(files.length){e.preventDefault();processImgFiles(tab,files)}
  };
}

function processImgFiles(tab,files){
  const readers=[];
  for(let i=0;i<files.length;i++){
    const f=files[i];
    const media=f.type&&f.type.startsWith('image/')?f.type:(f.name&&f.name.match(/\.(png|jpg|jpeg|gif|webp|bmp)$/i)?'image/'+f.name.split('.').pop().toLowerCase().replace('jpg','jpeg'):'image/png');
    readers.push(new Promise(res=>{
      const r=new FileReader();
      r.onload=function(e){
        const full=e.target.result;
        let data,detectedMedia=media;
        if(full.startsWith('data:')){
          const parts=full.split(',');
          const mimeMatch=parts[0].match(/data:([^;]+)/);
          if(mimeMatch)detectedMedia=mimeMatch[1];
          data=parts.slice(1).join(',');
        }else{
          data=full;
        }
        tab.images.push({data:data,media_type:detectedMedia});
        console.log('Image added:',detectedMedia,Math.round(data.length/1024)+'KB b64');
        res();
      };
      r.onerror=function(){console.error('FileReader error:',r.error);res();};
      r.readAsDataURL(f);
    }));
  }
  Promise.all(readers).then(()=>{
    rimgPreviews(tab);
    const inp=$('in-'+tab.id);if(inp)inp.focus();
  });
}

function rimgPreviews(tab){
  const ma=$('m-'+tab.id); if(!ma)return;
  let prev=$('ip-'+tab.id);
  if(prev)prev.remove();
  if(!tab.images.length)return;
  const d=E('div','img-previews',''); d.id='ip-'+tab.id;
  tab.images.forEach((img,i)=>{
    d.innerHTML+=`<div class="img-preview"><img src="data:${img.media_type};base64,${img.data}" onerror="this.parentElement.style.opacity='0.3'" loading="lazy"><button class="img-remove" onclick="rimg('${tab.id}',${i})" title="Remove">×</button></div>`;
  });
  ma.appendChild(d);
}

function rimg(tid,i){const t=tbyid(tid);if(t){t.images.splice(i,1);rimgPreviews(t)}}

function send(tab){
  const inp=$('in-'+tab.id);if(!inp)return;const t=inp.value.trim();
  if(!t&&!tab.images.length)return;
  if(!tab.started){S.sock.emit('start',{sid:tab.id,workdir:tab.workdir});tab.started=true}
  let uh=esc(t||'');
  if(tab.images.length){
    uh+='<div class="msg-imgs">';
    tab.images.forEach(img=>uh+=`<img src="data:${img.media_type};base64,${img.data}" class="msg-img">`);
    uh+='</div>';
  }
  amsg(tab,'user',uh);fmsg(tab);
  S.sock.emit('input',{sid:tab.id,text:t,images:tab.images,workdir:tab.workdir});
  if(t){tab.hist.push(t);if(tab.hist.length>MAX_HIST)tab.hist.shift();tab.hi=tab.hist.length}
  tab.images=[];inp.value='';ar(inp);
  const prev=$('ip-'+tab.id);if(prev)prev.remove();
}

function amsg(tab,role,html){
  if(tab.msgs.length>=MAX_MSGS)tab.msgs.splice(0,50);
  tab.msgs.push({role,h:html});
  const ma=$('m-'+tab.id);if(ma){const d=E('div','msg '+role,`<div class="msg-body">${html}</div>`);ma.appendChild(d);ma.scrollTop=ma.scrollHeight}
}

let _pendTab=null;
function aout(tab,text){
  if(!tab.cur){tab.cur={role:'assistant',h:''};tab.ctxt='';tab.msgs.push(tab.cur);
    const ma=$('m-'+tab.id);if(ma){const d=E('div','msg assistant','');d.id='c-'+tab.id;ma.appendChild(d)}}

  let en=text;
  en=en.replace(/(.+)\(y\/n\/a\/q\)\s*$/gim,`<div class="permission">$1<strong>(y/n/a/q)</strong><div class="prompt-btns">
    <button class="prompt-btn yes" onclick="qr('${tab.id}','y')">Yes (y)</button>
    <button class="prompt-btn no" onclick="qr('${tab.id}','n')">No (n)</button>
    <button class="prompt-btn" onclick="qr('${tab.id}','a')">Always (a)</button>
    <button class="prompt-btn" onclick="qr('${tab.id}','q')">Quit (q)</button></div></div>`);

  tab.ctxt+=en;
  tab.cur.h=marked.parse(tab.ctxt);
  updCur(tab);

  clearTimeout(_diffTimer);
  _diffTimer=setTimeout(()=>{pdiffs(tab);rdiffs(tab.diffs);rdiffbtn()},400);
}

function fmsg(tab){const d=$('c-'+tab.id);if(d)d.removeAttribute('id');tab.cur=null;tab.ctxt=''}

function qr(tid,key){const t=tbyid(tid);if(t){amsg(t,'system',`<em>${esc(key)}</em>`);S.sock.emit('input',{sid:tid,text:key})}}

// ─── Diff parse ───────────────────────────────────────────────────────
function pdiffs(tab){const re=/(?:```diff?\s*\n)([\s\S]*?)(?:```)/g;let m;tab.diffs=[];while((m=re.exec(tab.ctxt||''))!==null){
  const ls=m[1].split('\n');const h=ls.find(l=>l.startsWith('--- ')||l.startsWith('+++ ')||l.startsWith('diff '))||'Changes';
  tab.diffs.push({hdr:h.replace(/^[+\-]{3} /,'').replace(/^diff --git /,''),lines:ls})}}

// ─── Tab ops ──────────────────────────────────────────────────────────
function mktabAndSwitch(name,wd){const t=mktab(name,wd);S.tabs.push(t);S.active=t.id;savetabs();rtabs();rpane();return t}
function cltab(tid){if(S.tabs.length<=1)return;S.sock.emit('stop',{sid:tid});
  const i=S.tabs.findIndex(t=>t.id===tid);if(i<0)return;S.tabs.splice(i,1);
  if(S.active===tid)S.active=S.tabs[Math.min(i,S.tabs.length-1)]?.id;savetabs();rall()}
function swtab(tid){if(S.active===tid)return;S.active=tid;rpane();rtabs();rsidebar()}

// ─── Project persistence ──────────────────────────────────────────────
function loadproj(){fetch('/api/projects').then(r=>r.json()).then(d=>{
  S.projects=d.projects||[];S.lastPid=d.last_open;
  const lp=S.projects.find(p=>p.id===S.lastPid);
  if(lp&&lp.tabs&&lp.tabs.length){S.tabs=lp.tabs.map(t=>mktab(t.name,t.workdir||lp.workdir));S.active=S.tabs[0].id}
  else if(!S.tabs.length)mktabAndSwitch('Main',lp?.workdir||'/home/kali');
  rall()})}

function savetabs(){
  if(!S.lastPid)return;const p=S.projects.find(p=>p.id===S.lastPid);if(!p)return;
  p.tabs=S.tabs.map(t=>({id:t.id,name:t.name,workdir:t.workdir,createdAt:t.createdAt||new Date().toISOString()}));
  p.lastOpened=new Date().toISOString();
  fetch('/api/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(p)});
}

function swproj(pid){savetabs();S.tabs.forEach(t=>S.sock.emit('stop',{sid:t.id}));S.tabs=[];S.lastPid=pid;
  const p=S.projects.find(p=>p.id===pid);
  if(p&&p.tabs&&p.tabs.length){S.tabs=p.tabs.map(t=>mktab(t.name,t.workdir||p.workdir));S.active=S.tabs[0].id}
  else mktabAndSwitch('Main',p?.workdir||'/home/kali');
  fetch('/api/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...p,lastOpened:new Date().toISOString(),id:pid})});
  rall()}

function mkproj(){const n=$('new-proj-name').value.trim(),d=$('new-proj-dir').value.trim();if(!n)return;
  fetch('/api/projects',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({name:n,workdir:d||'/home/kali',tabs:[{id:'t'+Date.now().toString(36),name:'Main',workdir:d||'/home/kali',createdAt:new Date().toISOString()}]})})
  .then(r=>r.json()).then(sv=>{S.projects.unshift(sv);S.lastPid=sv.id;S.tabs=sv.tabs.map(t=>mktab(t.name,t.workdir||sv.workdir));S.active=S.tabs[0].id;clsnp();rall()})}

// ─── WebSocket ────────────────────────────────────────────────────────
function csock(){S.sock=io({transports:['websocket','polling']});
  S.sock.on('out',d=>{const t=tbyid(d.sid);if(t)aout(t,d.text)});
  S.sock.on('status',d=>{const t=tbyid(d.id);if(t){t.running=d.running;rtabs()}});
  S.sock.on('dead',d=>{const t=tbyid(d.sid);if(t){t.running=false;t.started=false;rtabs()}})}

// ─── Helpers ──────────────────────────────────────────────────────────
function esc(s){const d=document.createElement('div');d.textContent=s;return d.innerHTML}
function ar(i){i.style.height='auto';i.style.height=Math.min(i.scrollHeight,200)+'px'}
function cp(b){const c=b.parentElement.querySelector('code').textContent;navigator.clipboard.writeText(c).then(()=>{b.textContent='Copied!';b.classList.add('copied');setTimeout(()=>{b.textContent='Copy';b.classList.remove('copied')},2000)})}
function tdiff(){$('diff-panel').style.display=($('diff-panel').style.display==='none'||!$('diff-panel').style.display)?'flex':'none'}
function onp(){$('modal-new-project').style.display='flex';$('new-proj-name').focus()}
function clsnp(){$('modal-new-project').style.display='none';$('new-proj-name').value='';$('new-proj-dir').value=''}

// ─── Bindings ─────────────────────────────────────────────────────────
$('btn-toggle-sidebar').onclick=togsidebar;
$('btn-new-tab').onclick=()=>mktabAndSwitch();
$('btn-sidebar-new-tab').onclick=()=>mktabAndSwitch();
$('btn-clear').onclick=()=>{const t=atab();if(t){t.msgs=[];t.cur=null;t.ctxt='';t.diffs=[];rpane();rsidebar();rdiffs([]);rdiffbtn()}};
$('btn-toggle-diff').onclick=tdiff;
$('btn-diff-close').onclick=()=>$('diff-panel').style.display='none';
$('btn-diff-accept').onclick=()=>{const t=atab();if(t)qr(t.id,'y')};
$('btn-diff-reject').onclick=()=>{const t=atab();if(t)qr(t.id,'n')};
$('btn-save-project').onclick=savetabs;
$('btn-new-project').onclick=onp;
$('btn-sidebar-new-project').onclick=onp;
$('project-select').onchange=function(){if(this.value)swproj(this.value)};
$('btn-create-project').onclick=mkproj;
$('btn-cancel-project').onclick=clsnp;

document.onkeydown=function(e){
  if(e.key==='b'&&e.ctrlKey&&!e.shiftKey){e.preventDefault();togsidebar();return}
  if(e.key==='t'&&e.ctrlKey&&!e.shiftKey){e.preventDefault();mktabAndSwitch()}
  if(e.key==='w'&&e.ctrlKey){e.preventDefault();const t=atab();if(t&&S.tabs.length>1)cltab(t.id)}
  if(e.key==='s'&&e.ctrlKey){e.preventDefault();savetabs()}
  if(e.key==='\\\\'&&e.ctrlKey){e.preventDefault();tdiff()}
  if(e.key==='I'&&e.ctrlKey&&e.shiftKey){e.preventDefault();const t=atab();if(t){const fu=$('fu-'+t.id);if(fu)fu.click()}}
  if(e.key==='N'&&e.ctrlKey&&e.shiftKey){e.preventDefault();onp()}
  if(e.key==='Tab'&&e.ctrlKey){e.preventDefault();const i=S.tabs.findIndex(t=>t.id===S.active);swtab(S.tabs[e.shiftKey?(i>0?i-1:S.tabs.length-1):(i<S.tabs.length-1?i+1:0)].id)}
  if(e.altKey&&e.key>='1'&&e.key<='9'){e.preventDefault();const i=parseInt(e.key)-1;if(i<S.tabs.length)swtab(S.tabs[i].id)}
};

// ─── Init ─────────────────────────────────────────────────────────────
csock();loadproj();
