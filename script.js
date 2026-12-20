// Shared catalogue: entries can belong to individual authors or a team.
document.addEventListener("DOMContentLoaded", async () => {
  const container = document.getElementById("portfolio");
  const year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();

  const themes = ["dark", "light", "creamy"];
  const themeLabels = {dark:"Тёмная тема", light:"Светлая тема", creamy:"Кремовая тема"};
  const toggle = document.getElementById("theme-toggle");
  if (!toggle) return;
  let current = "dark";
  try {
    const saved = localStorage.getItem("theme");
    if (themes.includes(saved)) current = saved;
  } catch { /* The catalogue works with storage disabled. */ }
  function applyTheme() {
    document.body.classList.remove(...themes);
    document.body.classList.add(current);
    (toggle.querySelector(".theme-label") || toggle).textContent = themeLabels[current];
    toggle.title = themeLabels[current] + ". Переключить цветовую тему";
    toggle.setAttribute("aria-label", themeLabels[current] + ". Переключить цветовую тему");
  }
  applyTheme();
  toggle.addEventListener("click", () => {
    current = themes[(themes.indexOf(current) + 1) % themes.length];
    applyTheme();
    try { localStorage.setItem("theme", current); } catch { /* Optional preference. */ }
  });

  if (!container) return; // The journal uses only the shared theme control.
  const navigation = document.getElementById("site-nav");
  const navToggle = document.getElementById("nav-toggle");
  if (navigation && navToggle) {
    const mobile = matchMedia("(max-width:600px)");
    const setNavigation = open => {
      navToggle.hidden = !mobile.matches;
      navigation.hidden = mobile.matches && !open;
      navToggle.setAttribute("aria-expanded", String(!navigation.hidden));
    };
    setNavigation(false);
    mobile.addEventListener("change", () => setNavigation(false));
    navToggle.addEventListener("click", () => {
      const open = navigation.hidden;
      setNavigation(open);
      if (open) navigation.querySelector("a")?.focus({preventScroll:true});
    });
    navigation.addEventListener("click", e => {
      if (mobile.matches && e.target.closest("a")) setNavigation(false);
    });
    document.addEventListener("keydown", e => {
      if (e.key === "Escape" && mobile.matches && !navigation.hidden && (navigation.contains(document.activeElement) || document.activeElement === navToggle)) {
        setNavigation(false);
        navToggle.focus();
      }
    });
  }
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const arrivals = "IntersectionObserver" in window ? new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      arrivals.unobserve(entry.target);
      if (!motion.matches && entry.target.animate) {
        entry.target.animate([{opacity:.78},{opacity:1}], {duration:240,easing:"ease-out"});
      }
    }
  }, {threshold:.10}) : null;
  const filterState = document.getElementById("filter-state");
  const search = document.getElementById("project-search");
  const category = document.getElementById("category-filter");
  const author = document.getElementById("author-filter");
  const clear = document.getElementById("clear-filters");
  const count = document.getElementById("project-count");
  const message = document.getElementById("catalog-message");
  const items = [];
  const groups = new Map();
  const groupLabels = [["featured", "Основные проекты"], ["work", "Рабочие и открытые проекты"], ["demo", "Демонстрационные проекты"]];
  const clean = value => typeof value === "string" ? value.trim() : "";
  const normalize = value => value.toLocaleLowerCase("ru").replace(/ё/g,"е");
  const node = (tag, cls, value) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (value) el.textContent = value;
    return el;
  };
  function addOptions(select, values) {
    for (const value of [...new Set(values)].filter(Boolean).sort((a,b)=>a.localeCompare(b,"ru"))) {
      const option = node("option", "", value);
      option.value = value;
      select.append(option);
    }
  }
  function filter() {
    const query = normalize(search.value.trim());
    let visible = 0;
    for (const item of items) {
      const matches = (!category.value || item.category === category.value)
        && (!author.value || item.author === author.value)
        && (!query || query.split(/\s+/).every(word => item.searchText.includes(word)));
      item.element.hidden = !matches;
      if (matches) visible++;
    }
    for (const group of groups.values()) {
      group.element.hidden = !group.grid.querySelector(".catalog-item:not([hidden])");
    }
    count.textContent = "Показано: " + visible + " из " + items.length;
    message.hidden = visible !== 0;
    message.textContent = visible ? "" : "Проекты не найдены. Измените поиск или сбросьте фильтры.";
    clear.disabled = !query && !category.value && !author.value;
    if (filterState) {
      const active = Number(Boolean(query)) + Number(Boolean(category.value)) + Number(Boolean(author.value));
      filterState.hidden = active === 0;
      filterState.textContent = active ? "(" + active + ")" : "";
    }
  }
  for (const el of [search, category, author, clear]) el.disabled = true;

  try {
    const response = await fetch("projects.json");
    if (!response.ok) throw new Error("HTTP " + response.status);
    const projects = await response.json();
    if (!Array.isArray(projects)) throw new Error("Invalid catalogue");
    for (const [key,label] of groupLabels) {
      const element = node("section", "portfolio-group portfolio-group-" + key);
      element.dataset.group = key;
      element.hidden = true;
      const heading = node("h3", "group-heading", label);
      heading.id = "portfolio-" + key;
      element.setAttribute("aria-labelledby", heading.id);
      const grid = node("div", "portfolio-grid");
      element.append(heading, grid);
      container.append(element);
      groups.set(key, {element, grid});
    }
    for (const proj of projects) {
      if (!proj || !clean(proj.title) || !clean(proj.description)) continue;
      const title = clean(proj.title);
      const projectAuthor = clean(proj.author) || "Автор не указан";
      const projectCategory = clean(proj.category) || "Другие проекты";
      const status = clean(proj.status);
      // Explicit priority is separate from project status; new team work goes before demos.
      const group = status === "Демонстрационный проект" ? "demo"
        : proj.group === "featured" ? "featured" : proj.group === "demo" ? "demo" : "work";
      const images = Array.isArray(proj.images) ? proj.images
        .filter(image => image && safeImagePath(image.src))
        .map(image => ({src:image.src,label:clean(image.label) || "Изображение"})) : [];
      if (!images.length && safeImagePath(proj.preview)) images.push({src:proj.preview,label:"Компьютер"});
      const section = node("article", "catalog-item " + (images.length ? "project" : "catalog-card"));
      const gallery = images.length ? portfolioGallery({title, images}) : null;
      if (gallery && group !== "featured") section.append(gallery);
      const content = node("div", "card-content");
      const meta = node("div", "card-meta");
      meta.append(node("span", "", projectCategory));
      if (status) meta.append(node("span", "", status));
      meta.append(node("span", "card-author", "Автор: " + projectAuthor));
      const buttons = node("div", "buttons");
      for (const [value, label] of [[proj.website, "Открыть сайт"], [proj.demo, "Посмотреть демо"], [proj.code, "Исходный код"]]) {
        const url = safeExternalURL(value);
        if (!url) continue;
        const link = node("a", "", label);
        link.href = url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        buttons.append(link);
      }
      if (proj.journal === true) {
        const link = node("a", "", "Дневник разработки");
        link.href = "research/";
        buttons.prepend(link);
      }
      content.append(meta, node("h4", "", title), node("p", "", clean(proj.description)));
      if (buttons.childElementCount) content.append(buttons);
      section.append(content);
      if (gallery && group === "featured") section.append(gallery);
      groups.get(group).grid.append(section);
      if (arrivals && !motion.matches) arrivals.observe(section);
      const extra = [...(Array.isArray(proj.tags) ? proj.tags : []),
        ...(Array.isArray(proj.technologies) ? proj.technologies : [])].filter(value=>typeof value==="string");
      items.push({element:section,category:projectCategory,author:projectAuthor,
        searchText:normalize([title,proj.description,projectAuthor,projectCategory,status,...extra].join(" "))});
    }
    addOptions(category, items.map(item=>item.category));
    addOptions(author, items.map(item=>item.author));
    for (const el of [search, category, author]) el.disabled = false;
    search.addEventListener("input", filter);
    category.addEventListener("change", filter);
    author.addEventListener("change", filter);
    clear.addEventListener("click", () => {
      search.value = category.value = author.value = "";
      filter();
      search.focus();
    });
    filter();
  } catch (err) {
    console.error("Ошибка загрузки каталога:", err);
    count.textContent = "Не удалось загрузить каталог";
    message.hidden = false;
    message.textContent = "Обновите страницу для повторной попытки.";
  }
});

// Catalogue images are local public assets only, not executable or external URLs.
function safeImagePath(value) {
  return typeof value === "string" && /^images\/(?:portfolio\/[a-z0-9-]+\/)?[a-z0-9-]+\.(?:png|jpe?g|webp)$/i.test(value);
}

// Shared portfolio gallery; native dialog keeps keyboard focus inside.
function portfolioGallery(project) {
  const images = project.images?.length ? project.images : [{src:project.preview,label:"Компьютер"}];
  const el = (tag, cls, text) => {const n=document.createElement(tag); if(cls)n.className=cls;if(text)n.textContent=text;return n;};
  const button=(label,fn)=>{const b=el("button","gallery-button",label);b.type="button";b.addEventListener("click",fn);return b;};
  const root=el("div","project-gallery"), frame=el("button","gallery-frame"), img=el("img");
  frame.type="button";frame.setAttribute("aria-label","Увеличить изображение");img.loading="lazy";frame.append(img);
  img.addEventListener("load",()=>{
    if(!matchMedia("(prefers-reduced-motion: reduce)").matches && img.animate)
      img.animate([{opacity:.72},{opacity:1}],{duration:180,easing:"ease-out"});
  });
  const controls=el("div","gallery-controls"), caption=el("span","gallery-caption");
  caption.setAttribute("aria-live","polite");
  const dialog=el("dialog","portfolio-lightbox");dialog.setAttribute("aria-label",project.title+" — просмотр изображений");
  const bar=el("div","lightbox-toolbar"), viewport=el("div","lightbox-viewport"), large=el("img");
  viewport.tabIndex=0;viewport.setAttribute("aria-label","Прокручиваемое изображение");viewport.append(large);
  let index=0, zoom=1, fit="width", start=null, pinch=null;
  function scale(){const w=large.naturalWidth,h=large.naturalHeight;if(!w||!h)return;const base=Math.min(1,viewport.clientWidth/w,fit==="all"?viewport.clientHeight/h:Infinity);large.style.width=(w*base*zoom)+"px";large.style.height="auto";}
  large.addEventListener("load",scale);
  function render(){const item=images[index];img.src=item.src;img.alt=project.title+" — "+item.label;caption.textContent=item.label+" · "+(index+1)+"/"+images.length;if(dialog.open){large.src=item.src;large.alt=img.alt;zoom=1;viewport.scrollTo(0,0);scale();}}
  function move(delta){index=(index+delta+images.length)%images.length;render();}
  const prev=button("←",()=>move(-1)),next=button("→",()=>move(1));prev.setAttribute("aria-label","Предыдущее изображение");next.setAttribute("aria-label","Следующее изображение");
  if(images.length>1)controls.append(prev);controls.append(caption);if(images.length>1)controls.append(next);
  const close=button("Закрыть ×",()=>dialog.close());
  function changeZoom(n){zoom=Math.max(0.5,Math.min(5,n));scale();}
  bar.append(close,button("−",()=>changeZoom(zoom/1.25)),button("+",()=>changeZoom(zoom*1.25)),button("По ширине",()=>{fit="width";zoom=1;scale();}),button("Целиком",()=>{fit="all";zoom=1;scale();}));
  if(images.length>1)bar.append(button("←",()=>move(-1)),button("→",()=>move(1)));
  dialog.append(bar,viewport);root.append(frame,controls,dialog);
  frame.addEventListener("click",()=>{dialog.showModal();fit="width";render();close.focus();});
  dialog.addEventListener("close",()=>frame.focus());
  dialog.addEventListener("click",e=>{if(e.target===dialog)dialog.close();});
  dialog.addEventListener("keydown",e=>{if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault();move(e.key==="ArrowLeft"?-1:1);}});
  frame.addEventListener("touchstart",e=>{start=e.touches[0].clientX;},{passive:true});
  frame.addEventListener("touchend",e=>{if(start!==null&&Math.abs(e.changedTouches[0].clientX-start)>45){move(e.changedTouches[0].clientX<start?1:-1);e.preventDefault();}start=null;});
  viewport.addEventListener("touchstart",e=>{if(e.touches.length===2){pinch={distance:Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY),zoom};}},{passive:true});
  viewport.addEventListener("touchmove",e=>{if(pinch&&e.touches.length===2){e.preventDefault();changeZoom(pinch.zoom*Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY)/Math.max(1,pinch.distance));}},{passive:false});
  viewport.addEventListener("touchend",()=>{pinch=null;});viewport.addEventListener("touchcancel",()=>{pinch=null;});
  window.addEventListener("resize",()=>{if(dialog.open)scale();});
  render();return root;
}

// Reject executable and non-web URL schemes from portfolio data.
function safeExternalURL(value) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}
