const out=document.getElementById('out'),code=document.getElementById('code'),run=document.getElementById('run'),line=document.getElementById('line');
let py,busy=false,target=null;
function write(t,cls){const o=target||out;const s=document.createElement('span');if(cls)s.className=cls;s.textContent=t;o.appendChild(s);if(o===out)out.scrollTop=out.scrollHeight}
window.showPlot=function(b64){const i=document.createElement('img');i.src='data:image/png;base64,'+b64;i.alt='Plot';(target||out).appendChild(i)};
async function boot(){
  write('Loading Python…\n','sys');
  py=await loadPyodide({indexURL:'pyodide/',stdout:t=>write(t+'\n'),stderr:t=>write(t+'\n','err'),
    stdin:()=>{const v=window.prompt('input()');return v===null?'':v}});
  write('Loading numpy, pandas, matplotlib…\n','sys');
  await py.loadPackage(['numpy','pandas','matplotlib','micropip']);
  try{await py.runPythonAsync(`
import micropip
_b = __import__('js').location.href.split('?')[0].rsplit('/',1)[0] + '/pyodide/'
for _w in ["et_xmlfile-2.0.0-py3-none-any.whl","openpyxl-3.1.5-py2.py3-none-any.whl","seaborn-0.13.2-py3-none-any.whl"]:
    await micropip.install(_b + _w)
`)}catch(e){write('Optional extras (seaborn, openpyxl) unavailable\n','sys')}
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
    return None if r is None else repr(r)
`);
  write('Ready. Python '+py.runPython('import sys;sys.version.split()[0]')+' (in your browser, private to you)\n','sys');
  run.disabled=false;line.disabled=false;
}
async function exec(src,repl){
  if(busy)return;busy=true;run.disabled=true;
  try{
    await py.loadPackagesFromImports(src,{messageCallback:m=>write(m+'\n','sys')});
    const r=await py.runPythonAsync(src);
    if(repl&&r!==undefined&&r!==null)write(String(r)+'\n');
    await py.runPythonAsync('import matplotlib.pyplot as plt\nif plt.get_fignums(): plt.show()');
  }catch(e){write(String(e.message||e)+'\n','err')}
  busy=false;run.disabled=false;
}
run.addEventListener('click',()=>{write('\n▶ Run\n','sys');exec(code.value,false)});
document.getElementById('clear').addEventListener('click',()=>{out.textContent='';nbEl.querySelectorAll('.cout').forEach(o=>o.textContent='');nbEl.querySelectorAll('.gut').forEach(g=>g.textContent='[ ]')});
document.getElementById('file').addEventListener('change',async e=>{
  const f=e.target.files[0];if(!f)return;let t=await f.text();
  if(/\.ipynb$/i.test(f.name)){try{openNotebook(JSON.parse(t))}catch(err){write('Could not read notebook: '+err+'\n','err');return}
    document.getElementById('title').textContent=f.name;e.target.value='';return}
  showEditor();code.value=t;
  document.getElementById('title').textContent=f.name;write('Opened '+f.name+'\n','sys');e.target.value='';
});
document.getElementById('repl').addEventListener('submit',e=>{
  e.preventDefault();const v=line.value;if(!v.trim())return;line.value='';write('>>> '+v+'\n','sys');exec(v,true);
});
code.addEventListener('keydown',e=>{
  if(e.key==='Tab'){e.preventDefault();const s=code.selectionStart;code.setRangeText('    ',s,code.selectionEnd,'end')}
  if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();run.click()}
});
function fromNotebook(nb){
  const src=c=>Array.isArray(c.source)?c.source.join(''):(c.source||'');
  return (nb.cells||[]).map((c,i)=>{
    const t=src(c);
    if(c.cell_type==='code')return '# %% Cell '+(i+1)+'\n'+t.split('\n').map(l=>/^\s*[%!]/.test(l)?'# '+l:l).join('\n');
    return '# %% [markdown]\n'+t.split('\n').map(l=>'# '+l).join('\n');
  }).join('\n\n')+'\n';
}

const nbEl=document.getElementById('nb'),mainEl=document.querySelector('main'),replEl=document.getElementById('repl'),runAll=document.getElementById('runall');
let count=0;
function showEditor(){nbEl.hidden=true;mainEl.hidden=false;replEl.hidden=false;run.hidden=false;runAll.hidden=true}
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
async function runCell(c){
  if(busy||!py)return;busy=true;
  const ta=c.querySelector('textarea'),o=c.querySelector('.cout'),g=c.querySelector('.gut'),b=c.querySelector('.play');
  o.textContent='';g.textContent='[*]';b.disabled=true;target=o;
  let src=ta.value;
  try{
    const hm=src.match(/^\s*%%html\s*\n([\s\S]*)/i);
    if(hm){const n=sanitize(hm[1]);n.querySelectorAll('style').forEach(x=>x.remove());if(n.textContent.trim()||n.children.length)o.appendChild(n)}
    else{
      src=src.split('\n').map(l=>/^\s*%%?[A-Za-z]|^\s*!/.test(l)?'# '+l:l).join('\n');
      await py.loadPackagesFromImports(src);
      const r=await py.globals.get('_run_cell')(src);
      if(typeof r==='string'&&r[0]==='\x00')write(r.slice(1),'err');else if(r!==undefined&&r!==null)write(r+'\n','res');
      await py.runPythonAsync('import matplotlib.pyplot as plt\nif plt.get_fignums(): plt.show()');
    }
  }catch(e){write(String(e.message||e).replace(/^[\s\S]*?(File "<exec>"|Traceback)/,'$1')+'\n','err')}
  g.textContent='['+(++count)+']';b.disabled=false;target=null;busy=false;
}
function openNotebook(nb){
  const src=c=>Array.isArray(c.source)?c.source.join(''):(c.source||'');
  nbEl.textContent='';count=0;
  for(const c of nb.cells||[]){
    const t=src(c);const w=document.createElement('div');w.className='cell';
    if(c.cell_type==='code'){
      w.classList.add('code');
      w.innerHTML='<div class="gut">[ ]</div><div class="box"><textarea spellcheck="false" aria-label="Code cell"></textarea><div class="cout" aria-live="polite"></div></div><button class="play" title="Run cell (Shift+Enter)" aria-label="Run cell">&#9654;</button>';
      const ta=w.querySelector('textarea');ta.value=t;
      ta.addEventListener('input',()=>grow(ta));
      ta.addEventListener('keydown',e=>{
        if(e.key==='Tab'){e.preventDefault();ta.setRangeText('    ',ta.selectionStart,ta.selectionEnd,'end')}
        if(e.key==='Enter'&&(e.shiftKey||e.ctrlKey)){e.preventDefault();runCell(w).then(()=>{const all=[...nbEl.querySelectorAll('.code')],n=all[all.indexOf(w)+1];if(n)n.querySelector('textarea').focus()})}
      });
      w.querySelector('.play').addEventListener('click',()=>runCell(w));
      nbEl.appendChild(w);grow(ta);
    }else if(t.trim().replace(/^#\s*$/,'')){
      const m=document.createElement('div');m.className='md';const n=sanitize(md(t));m.appendChild(n);w.appendChild(m);nbEl.appendChild(w);
    }
  }
  mainEl.hidden=true;replEl.hidden=true;run.hidden=true;runAll.hidden=false;nbEl.hidden=false;nbEl.scrollTop=0;
  requestAnimationFrame(()=>nbEl.querySelectorAll('textarea').forEach(grow));
}
runAll.addEventListener('click',async()=>{for(const c of nbEl.querySelectorAll('.code')){await runCell(c)}});
boot().catch(e=>write('Failed to load Python: '+(e&&e.message||e)+'\n','err'));
