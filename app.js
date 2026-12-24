
const $=s=>document.querySelector(s);
let sb,items=[],cur=null,editId=null;

const h=(t,a={},...k)=>{
 const e=document.createElement(t);
 for(const[x,v]of Object.entries(a))
  x.startsWith("on")?e[x]=v:e.setAttribute(x,v);
 e.append(...k.flat().filter(c=>c!=null));
 return e;
};

const say=m=>$("#msg").textContent=m||"";
const num=v=>v===""||v==null?null:Number(v);
const isLow=i=>i.par!=null&&Number(i.qty)<=Number(i.par);
const soon=i=>i.expires&&(new Date(i.expires)-Date.now())<90*864e5;

async function load(){
 const{data,error}=await sb.from("items").select("*").order("category").order("name");
 if(error)return say("Could not load the list. Check your connection.");
 items=data;say();render();
}

function filtered(){
 const q=$("#q").value.toLowerCase(),c=$("#cat").value;
 return items.filter(i=>
  (!q||i.name.toLowerCase().includes(q))&&
  (!c||i.category===c)&&
  (!$("#low").checked||isLow(i))&&
  (!$("#exp").checked||soon(i))
 );
}

function render(){
 const cats=[...new Set(items.map(i=>i.category))],sel=$("#cat"),keep=sel.value;
 sel.replaceChildren(h("option",{value:""},"All categories"),...cats.map(c=>h("option",{value:c},c)));
 sel.value=keep;
 $("#cats").replaceChildren(...cats.map(c=>h("option",{value:c})));
 const f=filtered(),L=$("#list");
 L.replaceChildren();
 $("#stats").textContent=`${items.length} products, ${items.reduce((s,i)=>s+Number(i.qty),0).toLocaleString()} items. ${items.filter(isLow).length} low, ${items.filter(soon).length} expiring within 90 days. Showing ${f.length}.`;
 for(const c of cats){
  const rows=f.filter(i=>i.category===c);
  if(!rows.length)continue;
  L.append(h("table",{},
   h("thead",{},h("tr",{},h("th",{class:"c",colspan:4},c))),
   h("tbody",{},rows.map(row))
  ));
 }
}

function row(i){
 const act=h("td",{class:"act noprint"},
  h("button",{onclick:()=>openDlg(i)},"Edit"),
  " ",
  h("button",{onclick:()=>del(i)},"Delete")
 );
 return h("tr",{class:isLow(i)?"low":""},
  h("td",{},i.name,
   i.owner?h("small",{}," ["+i.owner+"]"):null,
   i.notes?h("br"):null,
   i.notes?h("small",{},i.notes):null
  ),
  h("td",{class:"q"},
   h("button",{class:"noprint",onclick:()=>adj(i,-1)},"-"),
   h("b",{},String(i.qty)),
   h("button",{class:"noprint",onclick:()=>adj(i,1)},"+")
  ),
  h("td",{},
   i.par!=null?h("small",{},"reorder at "+i.par):null,
   i.expires?h("div",{class:soon(i)?"soon":""},"exp "+i.expires):null
  ),
  act
 );
}

async function adj(i,d){
 const{error}=await sb.rpc("adjust_item",{p_id:i.id,p_delta:d});
 if(error)say("Not saved: "+error.message);
 await load();
}

function openDlg(i){
 editId=i?i.id:null;
 $("#dt").textContent=i?"Edit item":"Add item";
 const f=$("#f");
 for(const k of["name","category","qty","par","expires","owner","notes"])
  f.elements[k].value=i?(i[k]??""):(k==="qty"?0:"");
 $("#dlg").showModal();
}

async function del(i){
 if(!confirm("Delete "+i.name+"?"))return;
 const{error}=await sb.from("items").delete().eq("id",i.id);
 if(error)say(error.message);
 load();
}

$("#f").onsubmit=async e=>{
 const f=e.target;
 const o={
  name:f.elements.name.value.trim(),
  category:f.category.value.trim(),
  qty:num(f.qty.value),
  par:num(f.par.value),
  expires:f.expires.value||null,
  owner:f.owner.value.trim()||null,
  notes:f.notes.value.trim()||null
 };
 const r=editId
  ?await sb.from("items").update(o).eq("id",editId)
  :await sb.from("items").insert(o);
 if(r.error)say("Not saved: "+r.error.message);
 load();
};

$("#cancel").onclick=()=>$("#dlg").close();
$("#add").onclick=()=>openDlg();

for(const id of["q","cat","low","exp"])
 $("#"+id).oninput=render;

$("#print").onclick=()=>{
 $("#pdate").textContent=new Date().toLocaleString()+" by "+cur.email;
 print();
};

$("#csv").onclick=()=>{
 const q=s=>'"'+String(s??"").replace(/^[=+\-@]/,"'$&").replace(/"/g,'""')+'"';
 const t="\ufeffCategory,Item,Quantity,Reorder at,Expires,Owner,Notes\n"+
  filtered().map(i=>[i.category,i.name,i.qty,i.par,i.expires,i.owner,i.notes].map(q).join()).join("\n");
 const a=h("a",{
  href:URL.createObjectURL(new Blob([t],{type:"text/csv"})),
  download:"inventory.csv"
 });
 a.click();
};

$("#share").onclick=async()=>{
 const l=items.filter(isLow);
 const t="Low stock ("+new Date().toLocaleDateString()+"):\n"+
  (l.length?l.map(i=>`${i.name}: ${i.qty} (reorder at ${i.par})`).join("\n"):"Nothing is below its reorder level.");
 if(navigator.share)
  try{await navigator.share({title:"Low stock",text:t});return}catch(e){return}
 location.href="mailto:?subject="+encodeURIComponent("Low stock")+"&body="+encodeURIComponent(t);
};

async function showLog(){
 const{data,error}=await sb.from("activity").select("*").order("at",{ascending:false}).limit(200);
 $("#logbody").replaceChildren(
  error?h("p",{class:"err"},"Could not load changes."):
  h("table",{},
   h("thead",{},h("tr",{},["When","Who","What","Item","Detail"].map(x=>h("th",{},x)))),
   h("tbody",{},data.map(a=>h("tr",{},
    h("td",{},new Date(a.at).toLocaleString()),
    h("td",{},a.user_email),
    h("td",{},a.action),
    h("td",{},a.item_name),
    h("td",{},a.detail??"")
   )))
  )
 );
}

function tab(v){
 $("#stock").hidden=v!=="stock";
 $("#log").hidden=v!=="log";
 $("#tstock").className=v==="stock"?"on":"";
 $("#tlog").className=v==="log"?"on":"";
 if(v==="log")showLog();
}

$("#tstock").onclick=()=>tab("stock");
$("#tlog").onclick=()=>tab("log");

function enter(u){
 cur=u;
 $("#login").hidden=true;
 $("#app").hidden=false;
 $("#who").textContent=u.email;
 load();
 setInterval(load,30000);
}

$("#out").onclick=async()=>{
 await sb.auth.signOut();
 location.reload();
};

$("#login").onsubmit=async e=>{
 e.preventDefault();
 $("#lmsg").textContent="Signing in...";
 const{data,error}=await sb.auth.signInWithPassword({
  email:$("#em").value,
  password:$("#pw").value
 });
 if(error)$("#lmsg").textContent=error.message;
 else enter(data.user);
};

(async()=>{
 $("#login").hidden=false;
 $("#app").hidden=true;

 if(!CONFIG.url||!CONFIG.key){
  $("#lmsg").textContent="Setup needed: add your Supabase settings to config.js.";
  return;
 }

 sb=supabase.createClient(CONFIG.url,CONFIG.key);

 // Sign out any previous session so a fresh login is required.
 await sb.auth.signOut();

 $("#login").hidden=false;
 $("#app").hidden=true;
})();
