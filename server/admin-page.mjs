/** Trang /admin: chỉ là khung, số liệu lấy từ /api/admin sau khi nhập mã. Mọi chữ từ người chơi đi qua textContent. */
export const ADMIN_PAGE = `<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Flap Roast · Số liệu</title>
<style>
:root{color-scheme:light dark;--bg:#faf8f2;--card:#fff;--ink:#22231f;--dim:#676a61;--line:#e3dfd2;--act:#8a5a00}
@media(prefers-color-scheme:dark){:root{--bg:#171815;--card:#22231f;--ink:#f1efe6;--dim:#a5a79c;--line:#3a3b35;--act:#f2b93b}}
*{box-sizing:border-box}[hidden]{display:none!important}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 system-ui,sans-serif}
main{max-width:1000px;margin:auto;padding:24px 16px 64px}h1{font-size:22px;margin:0 0 16px}h2{font-size:17px;margin:36px 0 8px}
p{color:var(--dim);margin:4px 0 12px;max-width:70ch}form,.bar{display:flex;gap:8px;flex-wrap:wrap}
input,select,button{font:inherit;color:inherit;background:var(--card);border:1px solid var(--line);border-radius:8px;padding:8px 12px;min-height:40px}button{cursor:pointer;color:var(--act);font-weight:600}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin:16px 0}.tiles div{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:12px 14px}.tiles b{display:block;font-size:26px;line-height:1.2}.tiles span{color:var(--dim);font-size:13px}
.scroll{overflow-x:auto}table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}th,td{text-align:right;padding:7px 10px;border-bottom:1px solid var(--line);white-space:nowrap}th{color:var(--dim);font-weight:600;font-size:13px}th:first-child,td:first-child{text-align:left}
article{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:10px 14px;margin:8px 0}article small{color:var(--dim)}article pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;margin:4px 0 0}
</style></head><body><main><h1>Flap Roast · Số liệu</h1>
<form id="login"><input id="key" type="password" placeholder="Mã quản trị" aria-label="Mã quản trị" autocomplete="current-password" required><button>Xem</button></form><p id="msg" role="status"></p>
<div id="app" hidden><div class="bar"><select id="range" aria-label="Khoảng ngày"><option value="7">7 ngày</option><option value="14" selected>14 ngày</option><option value="30">30 ngày</option><option value="90">90 ngày</option></select><button id="reload" type="button">Tải lại</button></div>
<div class="tiles" id="tiles"></div>
<h2>Theo ngày</h2><p>“Quay lại hôm sau” = trong số người mới của ngày đó, bao nhiêu phần trăm mở lại game vào ngày kế tiếp. Mỗi máy tính là một người; người tắt thống kê không được đếm.</p><div class="scroll"><table id="days"></table></div>
<h2>Góp ý</h2><div id="fb"></div>
<h2>Bảng xếp hạng “Mọi lúc”</h2><p>Xoá người có tên xấu hoặc điểm gian lận khỏi mọi bảng.</p><div class="scroll"><table id="top"></table></div></div></main>
<script>
const $=(i)=>document.getElementById(i),el=(t,x)=>{const e=document.createElement(t);if(x!==undefined)e.textContent=x;return e};
let key='';const pct=(a,b)=>b?Math.round(100*a/b)+'%':'–',dec=(a,b)=>b?(a/b).toFixed(1):'–';
const next=(d)=>new Date(Date.parse(d)+864e5).toISOString().slice(0,10);
async function call(path,opt={}){const r=await fetch(path,{...opt,headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'}});const j=await r.json();if(!r.ok)throw new Error(j.error||r.status);return j}
function table(t,head,rows){const h=el('tr');head.forEach(x=>h.append(el('th',x)));t.replaceChildren(h,...rows.map(r=>{const tr=el('tr');r.forEach(c=>{const td=el('td');td.append(c);tr.append(td)});return tr}))}
async function load(){$('msg').textContent='Đang tải…';try{const d=await call('/api/admin?days='+$('range').value);$('login').hidden=true;$('app').hidden=false;$('msg').textContent='';
const D=d.days,keys=Object.keys(D).sort().reverse(),g=(k,x)=>(D[k]||{})[x]||0,sum=(x)=>keys.reduce((a,k)=>a+g(k,x),0);
const full=keys.filter(k=>D[next(k)]),n1=full.reduce((a,k)=>a+g(k,'new'),0),b1=full.reduce((a,k)=>a+g(next(k),'back_d1'),0);
$('tiles').replaceChildren(...[[sum('visit'),'lượt người chơi theo ngày'],[sum('new'),'người mới'],[pct(b1,n1),'quay lại hôm sau'],[dec(sum('run'),sum('visit')),'ván / người / ngày'],[pct(sum('runs_3'),sum('new')),'người mới chơi đủ 3 ván'],[sum('from_vs'),'vào từ link thách đấu']].map(([v,l])=>{const x=el('div');x.append(el('b',v),el('span',l));return x}));
table($('days'),['Ngày','Người chơi','Mới','Quay lại hôm sau','Quay lại sau 7 ngày','Số ván','Ván / người','Gửi thách đấu','Vào từ link','Gửi ảnh / clip','Thua ở stage 1·2·3·4'],keys.map(k=>{const w=new Date(Date.parse(k)+7*864e5).toISOString().slice(0,10);return [k,g(k,'visit'),g(k,'new'),D[next(k)]?pct(g(next(k),'back_d1'),g(k,'new')):'–',D[w]?pct(g(w,'back_d7'),g(k,'new')):'–',g(k,'run'),dec(g(k,'run'),g(k,'visit')),g(k,'share_vs'),g(k,'from_vs'),g(k,'share_card')+g(k,'share_clip'),[1,2,3,4].map(s=>g(k,'end_s'+s)).join(' · ')]}));
if(!keys.length)$('msg').textContent='Chưa có số liệu nào.';
$('fb').replaceChildren(...(d.feedback.length?d.feedback.map(f=>{const a=el('article');a.append(el('small',new Date(f.at).toLocaleString('vi-VN')+' · '+f.kind),el('pre',f.text));return a}):[el('p','Chưa có góp ý.')]));
table($('top'),['Tên','Điểm','Lúc',''],d.top.map(t=>{const b=el('button','Xoá');b.onclick=async()=>{if(!confirm('Xoá "'+t.name+'" khỏi mọi bảng?'))return;try{await call('/api/admin/remove',{method:'POST',body:JSON.stringify({player:t.player})});load()}catch(e){$('msg').textContent=e.message}};return [t.name,t.score,new Date(t.at).toLocaleString('vi-VN'),b]}));
}catch(e){$('msg').textContent=e.message}}
$('login').onsubmit=(e)=>{e.preventDefault();key=$('key').value.trim();load()};$('reload').onclick=load;$('range').onchange=load;
</script></body></html>`;
