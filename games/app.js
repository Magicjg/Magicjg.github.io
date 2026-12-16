const $ = id => document.getElementById(id);
const key = "aj.gameradar.favorites";
const api = "https://www.cheapshark.com/api/1.0/";
const money = n => Number(n).toLocaleString("es-MX",{minimumFractionDigits:2,maximumFractionDigits:2});
const valid = id => /^\d{1,12}$/.test(id);
const price = n => n !== null && n !== "" && Number.isFinite(+n) && +n>=0;
const favorites = new Map();
try {
  for (const [id,goal] of JSON.parse(localStorage.getItem(key) || "[]")) {
    if (valid(id) && (goal===null || price(goal)) && favorites.size<20) favorites.set(String(id),goal);
  }
} catch {}
const stores = new Map(), cache = new Map();
let fx, mode, query, current, items=[], version=0;
const pesos = n => fx ? "≈ $"+money(n*fx)+" MXN" : "";
const usd = n => "$"+money(n)+" USD";
const achieved = (id,n) => favorites.get(id)!=null && price(n) && Number(n)<=favorites.get(id);
function el(tag,text,cls) {
  const node=document.createElement(tag);
  node.textContent=text;
  if(cls) node.className=cls;
  return node;
}
async function get(url) {
  const hit=cache.get(url);
  if(hit && Date.now()-hit.time<300000) return hit.data;
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),12000);
  try {
    const res=await fetch(url,{signal:controller.signal,credentials:"omit",referrerPolicy:"no-referrer"});
    if(!res.ok) throw Error();
    const data=await res.json();
    if(data.error) throw Error();
    cache.set(url,{data,time:Date.now()});
    return data;
  } finally { clearTimeout(timer); }
}
function fromDetails(id,data) {
  const deals=data.deals.filter(d=>price(d.price)).sort((a,b)=>a.price-b.price);
  return {id,title:data.info.title,amount:deals[0]?.price,deals,low:data.cheapestPriceEver};
}
function render() {
  $("results").replaceChildren();
  $("saved").textContent="★ Favoritos ("+favorites.size+")";
  for(const item of items) {
    const {id,title,amount}=item;
    const card=el("article","");
    const head=el("div","","bar");
    const star=el("button",favorites.has(id)?"★":"☆","star");
    star.setAttribute("aria-label","Favorito · "+title);
    star.setAttribute("aria-pressed",favorites.has(id));
    star.onclick=()=>toggle(id,star);
    const badge=achieved(id,amount)?"Objetivo alcanzado":item.discount ? "−"+item.discount+"%" : favorites.get(id)!=null?"Meta "+usd(favorites.get(id)):"PC";
    head.append(el("span",badge,"badge"),star);
    const open=el("button","Comparar tiendas →","compare");
    open.setAttribute("aria-label","Comparar tiendas · "+title);
    open.onclick=()=>compare(item);
    card.append(head,el("h2",title),el("small",item.store || "Mejor precio disponible"),
      el("strong",price(amount)?usd(amount):"Sin ofertas"),el("small",price(amount)?pesos(amount):""),open);
    $("results").append(card);
  }
}
async function list(next,term="") {
  mode=next;query=term;
  const ticket=++version;
  items=[];render();
  $("retry").hidden=true;
  $("status").textContent="Consultando CheapShark…";
  for(const id of ["offers","saved"]) $(id).setAttribute("aria-pressed",mode===id);
  try {
    let rows=[];
    if(next==="saved") {
      const ids=[...favorites.keys()];
      if(ids.length) {
        const data=await get(api+"games?ids="+ids.join(","));
        rows=ids.filter(id=>data[id]?.info).map(id=>fromDetails(id,data[id]));
      }
    } else if(next==="search") {
      const data=await get(api+"games?"+new URLSearchParams({title:term,limit:18}));
      rows=data.map(d=>({id:d.gameID,title:d.external,amount:d.cheapest}));
    } else {
      const [deals]=await Promise.all([get(api+"deals?onSale=1&pageSize=24"),storeRequest]);
      const seen=new Set();
      for (const d of deals) {
        if(seen.has(d.gameID)) continue;
        seen.add(d.gameID);
        rows.push({id:d.gameID,title:d.title,amount:d.salePrice,discount:Math.floor(d.savings),store:stores.get(d.storeID)||"Oferta destacada"});
        if(rows.length===12) break;
      }
    }
    if(ticket!==version) return;
    items=rows.filter(r=>valid(r.id)&&r.title);
    $("status").textContent=items.length ? (next==="search"?"Resultados para «"+term+"»":next==="saved"?"Tus juegos guardados":"Ofertas destacadas") :
      next==="saved"&&!favorites.size?"Usa la estrella para guardar juegos aquí.":"Sin resultados disponibles.";
    render();
  } catch {
    if(ticket!==version) return;
    $("status").textContent="No se pudo consultar CheapShark. Prueba de nuevo en unos minutos.";
    $("retry").hidden=false;
  }
}
function persist(id,goal,feedback) {
  if(goal!==undefined && !favorites.has(id) && favorites.size>=20) {
    feedback.textContent="Puedes guardar hasta 20 juegos. Quita uno para continuar.";
    return false;
  }
  const updated=new Map(favorites);
  if(goal===undefined) updated.delete(id);
  else updated.set(id,goal);
  try { localStorage.setItem(key,JSON.stringify([...updated])); }
  catch { feedback.textContent="Tu navegador no permitió guardar el cambio.";return false; }
  if(goal===undefined) favorites.delete(id);
  else favorites.set(id,goal);
  if(mode==="saved") {
    items=items.filter(r=>favorites.has(r.id));
    if(!items.length) $("status").textContent="Usa la estrella para guardar juegos aquí.";
  }
  render();
  return true;
}
function toggle(id,button) {
  if(!persist(id,favorites.has(id)?undefined:null,$("status"))) return;
  if(button) {
    const i=items.findIndex(item=>item.id===id);
    ($("results").querySelectorAll(".star")[i] || $("saved")).focus();
  }
}
function updateGoal(keepInput=false) {
  const {id,amount}=current;
  const goal=favorites.get(id);
  if (!keepInput) $("goal").value=goal??"";
  $("goalStatus").textContent=goal==null?"":(achieved(id,amount)?"Objetivo alcanzado · ":"Objetivo guardado · ")+usd(goal);
  $("toggle").textContent=favorites.has(id)?"★ Quitar de favoritos":"☆ Añadir a favoritos";
}
async function compare(item) {
  const ticket=++version;
  current=item;
  $("title").textContent=item.title;
  $("low").textContent="Consultando tiendas…";
  $("prices").replaceChildren();
  updateGoal();
  $("detail").showModal();
  try {
    const [data]=await Promise.all([get(api+"games?id="+item.id),storeRequest]);
    if(ticket!==version || !$("detail").open) return;
    current=fromDetails(item.id,data);
    const low=current.low;
    $("low").textContent=price(low?.price) && +low.date>0 ?
      "Mínimo histórico · "+usd(low.price)+" · "+new Date(low.date*1000).toLocaleDateString("es-MX",{timeZone:"UTC"}) : "Sin mínimo registrado.";
    updateGoal(true);
    if(!current.deals.length) $("prices").textContent="No hay ofertas disponibles.";
    for(const d of current.deals) {
      const link=el("a","","deal");
      link.href="https://www.cheapshark.com/redirect?dealID="+encodeURIComponent(decodeURIComponent(d.dealID));
      link.target="_blank";link.rel="noopener noreferrer";
      const info=el("div",stores.get(d.storeID)||"Tienda "+d.storeID);
      if(+d.retailPrice>+d.price) info.append(el("s",usd(d.retailPrice)));
      const cost=el("div",usd(d.price)+" ↗");
      const converted=el("small",pesos(d.price));
      converted.dataset.price=d.price;
      cost.append(converted);
      link.append(info,cost);
      $("prices").append(link);
    }
  } catch {
    if(ticket===version) $("low").textContent="No se pudieron cargar las ofertas. Vuelve a intentarlo.";
  }
}
$("search").onsubmit=e=>{
  e.preventDefault();
  if($("query").value.trim()) list("search",$("query").value.trim());
};
$("offers").onclick=()=>{ $("query").value="";list("offers"); };
$("saved").onclick=()=>list("saved");
$("retry").onclick=()=>list(mode,query);
$("close").onclick=()=>$("detail").close();
$("target").onsubmit=e=>{
  e.preventDefault();
  if(persist(current.id,Number($("goal").value),$("goalStatus"))) updateGoal();
};
$("toggle").onclick=()=>{
  if(persist(current.id,favorites.has(current.id)?undefined:null,$("goalStatus"))) updateGoal();
};
$("theme").onclick=()=>{ $("theme").textContent=document.body.classList.toggle("light")?"☾":"☀"; };
const storeRequest=get(api+"stores").then(rows=>rows.forEach(s=>stores.set(s.storeID,s.storeName))).catch(()=>{});
get("https://api.frankfurter.dev/v2/rate/USD/MXN").then(r=>{
  if(!price(r.rate) || !+r.rate) throw Error();
  fx=+r.rate;
  for(const node of document.querySelectorAll("[data-price]")) node.textContent=pesos(node.dataset.price);
  $("fx").textContent="1 USD ≈ "+money(fx)+" MXN · "+r.date;
  render();
}).catch(()=>{ $("fx").textContent="Conversión a pesos no disponible"; });
list("offers");
