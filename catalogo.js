const byId = id => document.getElementById(id);
const search = byId("search");
const storageKey = "aj.favoritas";
const normalize = text => text.toLowerCase().normalize("NFD").replace(/\p{M}/gu,"");
const params = new URLSearchParams(location.search);
const all = "Todas", starred = "Favoritas";
const pageSize = 6;
let limit = pageSize;
let favorites = new Set();
try {
  favorites = new Set(JSON.parse(localStorage.getItem(storageKey) || "[]"));
} catch {}

const apps = [...document.querySelectorAll("#catalog .tile")].map(link => {
  const id = link.getAttribute("href");
  const name = link.querySelector("h3").textContent;
  const group = link.dataset.group;
  const terms = normalize([name,link.querySelector("p").textContent,link.dataset.keywords].join(" "));
  const card = document.createElement("div");
  const star = document.createElement("button");
  star.className = "star";
  star.setAttribute("aria-label","Favorita · "+name);
  star.innerHTML = '<svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 3 6.5 7 1-5 5 1.2 7L12 18l-6.2 3.5 1.2-7-5-5 7-1Z"/></svg>';
  link.replaceWith(card);
  card.append(link,star);
  star.onclick = () => {
    if (favorites.has(id)) favorites.delete(id);
    else favorites.add(id);
    try {
      localStorage.setItem(storageKey,JSON.stringify([...favorites]));
    } catch {
      byId("notice").textContent = "Las favoritas solo se conservarán mientras esta página esté abierta.";
    }
    render();
    if (card.hidden) byId("filters").querySelector('[aria-pressed=true]').focus();
  };
  return {id,group,terms,card,star};
});

const groups = [all,...new Set(apps.map(app => app.group)),starred];
let selected = groups.includes(params.get("grupo")) ? params.get("grupo") : all;
search.value = params.get("q") || "";
for (const group of groups) {
  const button = document.createElement("button");
  button.textContent = group===starred ? "☆ Favoritas" : group;
  button.onclick = () => { selected = group; update(); };
  byId("filters").append(button);
}

function update() {
  limit = pageSize;
  const url = new URL(location.href);
  if (selected===all) url.searchParams.delete("grupo");
  else url.searchParams.set("grupo",selected);
  if (search.value) url.searchParams.set("q",search.value);
  else url.searchParams.delete("q");
  render();
  history.replaceState(null,"",url);
}
function render() {
  const words = normalize(search.value.trim()).split(/\s+/);
  let matches = 0;
  for (const {id,group,terms,card,star} of apps) {
    const saved = favorites.has(id);
    star.setAttribute("aria-pressed",saved);
    star.title = saved ? "Quitar de favoritas" : "Guardar en favoritas";
    const included = selected===all || selected===group || (selected===starred && saved);
    const match = included && words.every(word => terms.includes(word));
    if (match) matches++;
    card.hidden = !match || matches>limit;
  }
  [...byId("filters").children].forEach((button,i) => button.setAttribute("aria-pressed",selected===groups[i]));
  byId("count").textContent = matches;
  byId("empty").hidden = matches>0;
  byId("empty").textContent = selected===starred && !search.value ?
    "Toca la estrella de una aplicación para guardarla aquí en este navegador." :
    "Sin resultados. Prueba otra palabra o cambia la categoría.";
  byId("more").hidden = matches<=pageSize;
  byId("more").textContent = matches>limit ? "Mostrar "+Math.min(pageSize,matches-limit)+" más ↓" : "Mostrar menos ↑";
}
byId("more").onclick = () => {
  const shown = apps.filter(app => !app.card.hidden).length;
  const expand = shown<Number(byId("count").textContent);
  limit = expand ? limit+pageSize : pageSize;
  render();
  if (expand) apps.filter(app => !app.card.hidden)[shown].card.firstChild.focus();
  else byId("apps").scrollIntoView();
};
search.oninput = update;
byId("searchbox").hidden = byId("filters").hidden = false;
render();
