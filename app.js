document.getElementById('file').addEventListener('change',async e=>{
  const files=[...e.target.files];e.target.value='';
  for(const f of files){
    if(/\.ipynb$/i.test(f.name)){let t=await f.text();try{openNotebook(JSON.parse(t))}catch(err){write('Could not read notebook: '+err+'\n','errbox');continue}
      titleEl.textContent=f.name;titleEl.title=f.name;continue}
    if(/\.(py|txt)$/i.test(f.name)){showEditor();code.value=await f.text();
      titleEl.textContent=f.name;titleEl.title=f.name;write('Opened '+f.name+'\n','sys');continue}
    if(!py){write('Python is still loading. Add '+f.name+' again in a moment.\n','sys');continue}
    const b=new Uint8Array(await f.arrayBuffer());putFile(f.name,b);putFile('Resources/Data/'+f.name,b);
    write('Added '+f.name+'\n','sys');
  }
});

const out=document.getElementById('out'),code=document.getElementById('code'),run=document.getElementById('run'),line=document.getElementById('line');
const nbEl=document.getElementById('nb'),mainEl=document.querySelector('main'),replEl=document.getElementById('repl'),runAll=document.getElementById('runall');
const titleEl=document.getElementById('title'),stateEl=document.getElementById('state'),clearBtn=document.getElementById('clear');
let py,busy=false,target=null,count=0;

function write(t,cls){const o=target||out;const s=document.createElement('span');if(cls)s.className=cls;s.textContent=t;o.appendChild(s);o.scrollTop=o.scrollHeight}
window.showPlot=function(b64){
  const i=document.createElement('img');i.src='data:image/png;base64,'+b64;i.alt='Plot';
  const o=target||out;o.appendChild(i);
  i.addEventListener('load',()=>requestAnimationFrame(()=>{
    o.scrollTop=o.scrollHeight;
    if(o!==out){const r=i.getBoundingClientRect(),b=nbEl.getBoundingClientRect();if(r.bottom>b.bottom||r.top<b.top)i.scrollIntoView({block:'nearest'})}
  }));
};
window.showHTML=function(h){
  const n=sanitize(String(h));if(!n)return;n.querySelectorAll('style').forEach(x=>x.remove());
  const w=document.createElement('div');w.className='html-out';w.appendChild(n);
  const o=target||out;o.appendChild(w);o.scrollTop=o.scrollHeight;
};
const COURSE_FILES=["Data/bookworm_central.csv","Data/bwc_monthly_spends.csv","Data/cathedral_leisure.csv","Data/test_scores.csv","Data/tickets.csv","Data/unclean_data.csv","Data/weather_data.csv","Images/logo.png","Styles/baltic_style.mplstyle"];
function putFile(path,bytes){
  if(path[0]!=='/')path=py.FS.cwd()+'/'+path;
  const dir=path.slice(0,path.lastIndexOf('/'));
  if(dir)py.FS.mkdirTree(dir);
  py.FS.writeFile(path,bytes);
}
async function loadCourseFiles(){
  await Promise.all(COURSE_FILES.map(async f=>{
    try{const r=await fetch('Resources/'+f);if(!r.ok)return;const b=new Uint8Array(await r.arrayBuffer());
      putFile('Resources/'+f,b);putFile('/home/'+f,b);}catch(e){console.warn('course file',f,e)}
  }));
}
function pkgMsg(m){const s=String(m);if(/already loaded|No new packages/i.test(s))return;write(s+'\n','sys')}

function setState(kind,text){stateEl.className='state '+kind;stateEl.querySelector('.state-text').textContent=text}
function setBusy(b){
  busy=b;document.body.classList.toggle('busy',b);
  run.disabled=b||!py;line.disabled=b||!py;runAll.disabled=b||!py;
  run.textContent=b?'Running…':'Run';runAll.textContent=b?'Running…':'Run all';
  run.classList.toggle('is-busy',b);runAll.classList.toggle('is-busy',b);
  run.setAttribute('aria-busy',b?'true':'false');runAll.setAttribute('aria-busy',b?'true':'false');
  nbEl.querySelectorAll('.play').forEach(x=>x.disabled=b||!py);
}

async function boot(){
  setState('loading','Loading');
  write('Loading Python…\n','sys');
  py=await loadPyodide({indexURL:'pyodide/',stdout:t=>write(t+'\n'),stderr:t=>{
    if(/font cache|temporary cache directory/i.test(t))return;
    write(t+'\n',/Warning\b|^\s*warnings\.warn\(/.test(t)?'warn':'err');
  },stdin:()=>{const v=window.prompt('input()');return v===null?'':v}});
  write('Loading numpy, pandas, matplotlib…\n','sys');
  await py.loadPackage(['numpy','pandas','matplotlib','micropip']);
  try{await py.runPythonAsync(`
import micropip
_b = __import__('js').location.href.split('?')[0].rsplit('/',1)[0] + '/pyodide/'
for _w in ["et_xmlfile-2.0.0-py3-none-any.whl","openpyxl-3.1.5-py2.py3-none-any.whl","seaborn-0.13.2-py3-none-any.whl","tabulate-0.10.0-py3-none-any.whl"]:
    await micropip.install(_b + _w)
`)}catch(e){write('Optional extras (seaborn, openpyxl, tabulate) unavailable\n','sys')}
  await py.runPythonAsync(`
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt, io, base64, js
def _show(*a,**k):
    for n in plt.get_fignums():
        b=io.BytesIO(); plt.figure(n).savefig(b,format="png",bbox_inches="tight")
        js.showPlot(base64.b64encode(b.getvalue()).decode())
    plt.close("all")
plt.show=_show
import sys
from pyodide.code import eval_code_async as _eca
async def _run_cell(src):
    try:
        r = await _eca(src, globals(), filename="<cell>")
    except BaseException as e:
        import traceback
        fr = [f for f in traceback.extract_tb(e.__traceback__) if f.filename == "<cell>"]
        return "\\x00" + "".join(traceback.format_list(fr)) + "".join(traceback.format_exception_only(type(e), e))
    if r is None: return None
    if hasattr(r, "_repr_html_"):
        try:
            h = r._repr_html_()
            if h: return "\\x01" + h
        except Exception: pass
    return repr(r)
`);
  py.runPython(`
import builtins, js
def _cs_input(prompt=""):
    prompt = str(prompt)
    v = js.prompt(prompt.strip() or "Enter a value")
    if v is None:
        raise KeyboardInterrupt("Input cancelled")
    print(prompt + v)
    return v
builtins.input = _cs_input
def _cs_display(*objs, **kw):
    for o in objs:
        h = None
        if hasattr(o, "_repr_html_"):
            try: h = o._repr_html_()
            except Exception: h = None
        if h: js.showHTML(h)
        else: print(repr(o) if not isinstance(o, str) else o)
builtins.display = _cs_display
`);
  await loadCourseFiles();
  write('Ready · Python '+py.runPython('import sys;sys.version.split()[0]')+'\n','sys');
  setBusy(false);setState('ready','Ready');
}

async function exec(src,repl){
  if(busy||!py)return;
  setBusy(true);
  try{
    await py.loadPackagesFromImports(src,{messageCallback:pkgMsg});
    const r=await py.runPythonAsync(src);
    if(repl&&r!==undefined&&r!==null)write(String(r)+'\n','res');
    await py.runPythonAsync('import matplotlib.pyplot as plt\nif plt.get_fignums(): plt.show()');
  }catch(e){write(String(e.message||e)+'\n','errbox')}
  setBusy(false);
}

run.addEventListener('click',()=>{if(run.disabled)return;write('▶ Run\n','sys');exec(code.value,false)});

clearBtn.addEventListener('click',()=>{
  out.textContent='';
  nbEl.querySelectorAll('.cout').forEach(o=>o.textContent='');
  nbEl.querySelectorAll('.gut').forEach(g=>g.textContent='[ ]');
  nbEl.querySelectorAll('.cell.code').forEach(c=>c.classList.remove('ok','err','running'));
  count=0;
});

document.getElementById('file').addEventListener('change',async e=>{
  const f=e.target.files[0];if(!f)return;let t=await f.text();
  if(/\.ipynb$/i.test(f.name)){try{openNotebook(JSON.parse(t))}catch(err){write('Could not read notebook: '+err+'\n','errbox');return}
    titleEl.textContent=f.name;titleEl.title=f.name;e.target.value='';return}
  showEditor();code.value=t;
  titleEl.textContent=f.name;titleEl.title=f.name;write('Opened '+f.name+'\n','sys');e.target.value='';
});

document.getElementById('repl').addEventListener('submit',e=>{
  e.preventDefault();const v=line.value;if(!v.trim())return;line.value='';write('>>> '+v+'\n','sys');exec(v,true);
});

code.addEventListener('keydown',e=>{
  if(e.key==='Escape'){code.blur();return}
  if(e.key==='Tab'&&!e.shiftKey){e.preventDefault();const s=code.selectionStart;code.setRangeText('    ',s,code.selectionEnd,'end')}
  if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();run.click()}
});

function showEditor(){nbEl.hidden=true;mainEl.hidden=false;replEl.hidden=false;run.hidden=false;runAll.hidden=true;runAll.classList.remove('primary')}

function sanitize(html){
  const d=new DOMParser().parseFromString('<div>'+html+'</div>','text/html');
  d.querySelectorAll('script,iframe,object,embed,link,meta,form,base').forEach(n=>n.remove());
  d.querySelectorAll('img').forEach(n=>{if(!/^(https?:|data:)/i.test(n.getAttribute('src')||''))n.remove()});
  d.querySelectorAll('*').forEach(n=>{for(const a of [...n.attributes]){if(/^on/i.test(a.name)||/^\s*javascript:/i.test(a.value))n.removeAttribute(a.name)}});
  return d.body.firstChild;
}
function esc(t){return t.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}
function md(t){
  if(/^\s*</.test(t))return t;
  const inl=x=>esc(x).replace(/`([^`]+)`/g,'<code>$1</code>').replace(/\*\*([^*]+)\*\*/g,'<b>$1</b>').replace(/\*([^*]+)\*/g,'<i>$1</i>').replace(/\[([^\]]+)\]\(([^)\s]+)\)/g,'<a href="$2" target="_blank" rel="noopener">$1</a>');
  let h='',list=false;
  for(const l of t.split('\n')){
    const m=l.match(/^(#{1,6})\s+(.*)/),li=l.match(/^\s*[-*]\s+(.*)/);
    if(list&&!li){h+='</ul>';list=false}
    if(m)h+='<h'+m[1].length+'>'+inl(m[2])+'</h'+m[1].length+'>';
    else if(li){if(!list){h+='<ul>';list=true}h+='<li>'+inl(li[1])+'</li>'}
    else if(l.trim())h+='<p>'+inl(l)+'</p>';
  }
  return h+(list?'</ul>':'');
}
function grow(ta){ta.style.height='auto';ta.style.height=(ta.scrollHeight+2)+'px'}
let growRaf=0;
addEventListener('resize',()=>{
  if(growRaf)return;
  growRaf=requestAnimationFrame(()=>{growRaf=0;if(!nbEl.hidden)nbEl.querySelectorAll('textarea').forEach(grow)});
});

async function runCell(c){
  if(busy||!py)return;
  setBusy(true);
  const ta=c.querySelector('textarea'),o=c.querySelector('.cout'),g=c.querySelector('.gut'),b=c.querySelector('.play');
  c.classList.remove('ok','err');c.classList.add('running');
  o.textContent='';g.textContent='[*]';target=o;
  let src=ta.value,failed=false;
  try{
    const hm=src.match(/^\s*%%html\s*\n([\s\S]*)/i);
    if(hm){const n=sanitize(hm[1]);n.querySelectorAll('style').forEach(x=>x.remove());if(n.textContent.trim()||n.children.length)o.appendChild(n)}
    else{
      src=src.split('\n').map(l=>/^\s*%%?[A-Za-z]|^\s*!/.test(l)?'# '+l:l).join('\n');
      await py.loadPackagesFromImports(src,{messageCallback:pkgMsg});
      const r=await py.globals.get('_run_cell')(src);
      if(typeof r==='string'&&r[0]==='\x00'){write(r.slice(1),'errbox');failed=true}else if(typeof r==='string'&&r[0]==='\x01'){showHTML(r.slice(1))}else if(r!==undefined&&r!==null)write(r+'\n','res');
      await py.runPythonAsync('import matplotlib.pyplot as plt\nif plt.get_fignums(): plt.show()');
    }
  }catch(e){write(String(e.message||e).replace(/^[\s\S]*?(File "<exec>"|Traceback)/,'$1')+'\n','errbox');failed=true}
  c.classList.remove('running');c.classList.add(failed?'err':'ok');
  g.textContent='['+(++count)+']';target=null;setBusy(false);
}

function openNotebook(nb){
  const src=c=>Array.isArray(c.source)?c.source.join(''):(c.source||'');
  nbEl.textContent='';count=0;
  for(const c of nb.cells||[]){
    const t=src(c);const w=document.createElement('div');w.className='cell';
    if(c.cell_type==='code'){
      w.classList.add('code');
      w.innerHTML='<div class="gut">[ ]</div><button class="play" title="Run cell (Shift+Enter)" aria-label="Run cell">&#9654;</button><div class="box"><textarea spellcheck="false" aria-label="Code cell"></textarea><div class="cout" aria-live="polite"></div></div>';
      const ta=w.querySelector('textarea');ta.value=t;
      ta.addEventListener('input',()=>grow(ta));
      ta.addEventListener('keydown',e=>{
        if(e.key==='Escape'){ta.blur();return}
        if(e.key==='Tab'&&!e.shiftKey){e.preventDefault();ta.setRangeText('    ',ta.selectionStart,ta.selectionEnd,'end')}
        if(e.key==='Enter'&&(e.shiftKey||e.ctrlKey||e.metaKey)){e.preventDefault();runCell(w).then(()=>{const all=[...nbEl.querySelectorAll('.code')],n=all[all.indexOf(w)+1];if(n)n.querySelector('textarea').focus()})}
      });
      w.querySelector('.play').addEventListener('click',()=>runCell(w));
      nbEl.appendChild(w);grow(ta);
    }else if(t.trim().replace(/^#\s*$/,'')){
      const m=document.createElement('div');m.className='md';const n=sanitize(md(t));m.appendChild(n);w.appendChild(m);nbEl.appendChild(w);
    }
  }
  mainEl.hidden=true;replEl.hidden=true;run.hidden=true;runAll.hidden=false;runAll.classList.add('primary');nbEl.hidden=false;nbEl.scrollTop=0;
  setBusy(busy);
  requestAnimationFrame(()=>nbEl.querySelectorAll('textarea').forEach(grow));
}

runAll.addEventListener('click',async()=>{
  if(busy||!py)return;
  for(const c of nbEl.querySelectorAll('.cell.code')){
    c.scrollIntoView({block:'start'});
    await runCell(c);
  }
});

boot().catch(e=>{setState('error','Unavailable');write('Failed to load Python: '+(e&&e.message||e)+'\n','errbox');setBusy(false)});
