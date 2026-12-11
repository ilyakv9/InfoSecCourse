(() => {
"use strict";
const source = window.COURSE_SOURCE || "";
const STORAGE_KEY = "infosec-course-progress-v1";
const content = document.getElementById("content");
const nav = document.getElementById("courseNav");
const toast = document.getElementById("toast");
let pages = [];
let current = 0;
let progress = loadProgress();
let toastTimer;

function loadProgress(){try{return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {done:[],last:0}}catch(e){return {done:[],last:0}}}
function saveProgress(){try{localStorage.setItem(STORAGE_KEY,JSON.stringify(progress))}catch(e){showToast("Браузер не разрешил сохранить прогресс")}}
function showToast(message){toast.textContent=message;toast.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>toast.classList.remove("show"),2400)}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function inline(s){
  let x=escapeHtml(s);
  x=x.replace(/`([^`]+)`/g,'<code>$1</code>');
  x=x.replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>');
  x=x.replace(/\*(.+?)\*/g,'<em>$1</em>');
  x=x.replace(/~~(.+?)~~/g,'<del>$1</del>');
  x=x.replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g,'<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  return x;
}
function isTableLine(line){return /^\s*\|.*\|\s*$/.test(line)}
function renderTable(rows){
  const cells = row => row.trim().replace(/^\|/,"").replace(/\|$/,"").split("|").map(c=>c.trim());
  const head=cells(rows[0]), body=rows.slice(2).map(cells);
  return `<div class="table-wrap"><table><thead><tr>${head.map(c=>`<th>${inline(c)}</th>`).join("")}</tr></thead><tbody>${body.map(r=>`<tr>${head.map((_,i)=>`<td>${inline(r[i]||"")}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}
function renderMarkdown(md){
  const lines=md.split(/\r?\n/);let out="",i=0;
  while(i<lines.length){
    let line=lines[i],trim=line.trim();
    if(!trim){i++;continue}
    if(trim==="---"||trim==="\\---"){out+='<hr class="md-rule">';i++;continue}
    if(/^```/.test(trim)){
      const lang=trim.slice(3).trim();i++;let code=[];
      while(i<lines.length&&!/^```/.test(lines[i].trim()))code.push(lines[i++]);
      i++;out+=`<pre><button class="copy-code" type="button">Копировать</button><code>${escapeHtml(code.join("\n"))}</code></pre>`;continue;
    }
    const h=trim.match(/^(#{1,6})\s+(.+)$/);
    if(h){const level=Math.min(3,Math.max(2,h[1].length));out+=`<h${level}>${inline(h[2])}</h${level}>`;i++;continue}
    if(isTableLine(line)){
      let rows=[];while(i<lines.length&&isTableLine(lines[i]))rows.push(lines[i++]);
      if(rows.length>=2)out+=renderTable(rows);continue;
    }
    if(/^>\s?/.test(trim)){
      let q=[];while(i<lines.length&&/^\s*>/.test(lines[i]))q.push(lines[i++].replace(/^\s*>\s?/,""));
      out+=`<blockquote>${renderMarkdown(q.join("\n"))}</blockquote>`;continue;
    }
    if(/^(\*|-|\+)\s+/.test(trim)){
      let items=[];while(i<lines.length&&/^(\s*)(\*|-|\+)\s+/.test(lines[i]))items.push(lines[i++].replace(/^\s*(\*|-|\+)\s+/,""));
      out+=`<ul>${items.map(v=>`<li>${inline(v)}</li>`).join("")}</ul>`;continue;
    }
    if(/^\d+\.\s+/.test(trim)){
      let items=[];while(i<lines.length&&/^\s*\d+\.\s+/.test(lines[i]))items.push(lines[i++].replace(/^\s*\d+\.\s+/,""));
      out+=`<ol>${items.map(v=>`<li>${inline(v)}</li>`).join("")}</ol>`;continue;
    }
    let para=[trim];i++;
    while(i<lines.length&&lines[i].trim()&&!/^(#{1,6})\s/.test(lines[i].trim())&&!/^```/.test(lines[i].trim())&&!/^(\*|-|\+)\s+/.test(lines[i].trim())&&!/^\d+\.\s+/.test(lines[i].trim())&&!/^\s*>/.test(lines[i])&&!isTableLine(lines[i])&&lines[i].trim()!=="---")para.push(lines[i++].trim());
    out+=`<p>${inline(para.join(" "))}</p>`;
  }
  return out;
}
function splitPages(md){
  const lines=md.split(/\r?\n/);let title="",meta="",intro=[],rawPages=[],currentPage=null,partTwo="";
  for(let i=0;i<lines.length;i++){
    const line=lines[i];
    if(/^# Курс/.test(line)){title=line.replace(/^#\s*/,"");continue}
    if(!title && line.trim() && !line.startsWith("#")){meta=line.trim();continue}
    if(/^# Часть II/.test(line)){partTwo=line.replace(/^#\s*/,"");continue}
    if(/^# /.test(line)){
      if(currentPage)rawPages.push(currentPage);
      const heading=line.replace(/^#\s*/,"");
      currentPage={title:heading,body:[],kind:/^Модуль \d+/.test(heading)?"module":heading==="Итоговый тест"?"final":heading==="Памятка на одну страницу"?"memo":heading==="Глоссарий"?"glossary":"other"};
      if(currentPage.kind==="module" && /^Модуль 14/.test(heading) && partTwo)currentPage.body.push(`> ${partTwo}`);
    }else if(currentPage)currentPage.body.push(line);
    else intro.push(line);
  }
  if(currentPage)rawPages.push(currentPage);
  const introBody=intro.join("\n").trim();
  const firstModule=rawPages.findIndex(p=>p.kind==="module");
  const introPage={title:"Введение",body:introBody,kind:"intro"};
  pages=[introPage,...rawPages.map(p=>({...p,body:p.body.join("\n").trim()}))];
  pages.forEach((p,i)=>{p.id="page-"+i;p.index=i;p.duration=(p.body.match(/Ориентир:\s*([^.\n]+)/)||[])[1]||"";});
}
function moduleNumber(page){const m=page.title.match(/^Модуль\s+(\d+)/);return m?m[1]:""}
function groupName(page){
  if(page.kind==="intro")return "СТАРТ";
  const n=Number(moduleNumber(page));
  if(n<=2)return "ФУНДАМЕНТ";
  if(n<=5)return "ЛЮДИ И ДОСТУП";
  if(n<=7)return "ПОВСЕДНЕВНАЯ РАБОТА";
  if(n<=10)return "ТЕХНОЛОГИИ";
  if(n<=13)return "ПРАВИЛА И ОТВЕТСТВЕННОСТЬ";
  if(n>=14&&n<=16)return "УГЛУБЛЁННЫЕ ТЕМЫ";
  return "СПРАВОЧНЫЕ МАТЕРИАЛЫ";
}
function pageShortTitle(p){
 if(p.kind==="intro")return "Обзор курса";
 return p.title.replace(/^Модуль\s+\d+\.\s*/,"");
}
function renderNav(){
 nav.innerHTML="";let lastGroup="";
 pages.forEach((p,i)=>{
   const group=groupName(p);
   if(group!==lastGroup){const label=document.createElement("div");label.className="nav-group-label";label.textContent=group;nav.append(label);lastGroup=group}
   const a=document.createElement("button");a.className="nav-link"+(i===current?" active":"")+(progress.done.includes(p.id)?" done":"");a.type="button";
   const n=p.kind==="intro"?"⌂":p.kind==="module"?moduleNumber(p):p.kind==="final"?"✓":p.kind==="memo"?"✦":"Aa";
   a.innerHTML=`<span class="nav-num">${escapeHtml(n)}</span><span class="nav-title">${escapeHtml(pageShortTitle(p))}</span>${progress.done.includes(p.id)?'<span class="nav-check">✓</span>':""}`;
   a.addEventListener("click",()=>go(i));nav.append(a);
 });
 updateProgress();
}
function updateProgress(){
 const lessons=pages.filter(p=>p.kind==="module"||p.kind==="intro");
 const done=lessons.filter(p=>progress.done.includes(p.id)).length;
 const pct=Math.round(done/lessons.length*100);
 document.getElementById("sideProgressBar").style.width=pct+"%";
 document.getElementById("sideProgressText").textContent=pct+"%";
 document.getElementById("mobileProgressBar").style.width=pct+"%";
}
function buildQuizCards(body){
  const marker="## Вопросы для закрепления";
  const idx=body.indexOf(marker);
  if(idx<0)return renderMarkdown(body);
  const before=body.slice(0,idx),quiz=body.slice(idx+marker.length);
  const blocks=quiz.split(/(?=### Вопрос \d+)/).filter(x=>x.trim());
  let html=renderMarkdown(before)+`<h2>Проверьте себя</h2><p>Выберите ответ. После выбора появится объяснение из учебного материала.</p>`;
  blocks.forEach((b,k)=>{
    const q=(b.match(/\*\*Вопрос:\*\*\s*([\s\S]*?)(?=\n\n|\n\*|\n-)/)||[])[1]||"";
    const opts=[...b.matchAll(/^\s*\*\s+(.+)$/gm)].map(m=>m[1].replace(/^[А-Я]\)\s*/,"").trim());
    const labels=[...b.matchAll(/^\s*\*\s+([А-Я])\)\s*(.+)$/gm)].map(m=>({letter:m[1],text:m[2]}));
    const answer=(b.match(/\*\*Правильный ответ:\*\*\s*([А-Я])/ )||[])[1]||"";
    const why=(b.match(/\*\*Почему:\*\*\s*([\s\S]*?)(?=\n\n|$)/)||[])[1]||"";
    if(!q||!labels.length||!answer){html+=renderMarkdown(b);return}
    const id=`q-${current}-${k}`;
    html+=`<div class="quiz-card" data-answer="${escapeHtml(answer)}"><span class="quiz-label">ВОПРОС ${k+1} · ЗАКРЕПЛЕНИЕ</span><h4>${inline(q)}</h4><div class="quiz-options">${labels.map(o=>`<button class="quiz-option" type="button" data-letter="${o.letter}">${o.letter}) ${inline(o.text)}</button>`).join("")}</div><div class="quiz-feedback"><b></b><span>${inline(why)}</span></div><button class="quiz-retry" type="button">Попробовать ещё раз</button></div>`;
  });
  return html;
}
function renderFinal(body){
  // The source's 15 final-test questions remain available as a non-graded review bank.
  const parts=body.split("## Вопросы");
  const intro=parts[0]||"";
  const questions=parts.slice(1).join("## Вопросы");
  let html=renderMarkdown(intro);
  html+=`<div class="test-banner"><h3>Финальная проверка знаний</h3><p>Итоговая аттестация проводится отдельно. Нажмите кнопку, чтобы открыть Google Forms. Ссылка временная — замените <code>GOOGLE_FORM_URL</code> в файле <code>js/app.js</code> на адрес своей формы.</p><a class="btn btn-primary" href="GOOGLE_FORM_URL" target="_blank" rel="noopener">Перейти к итоговому тесту ↗</a></div>`;
  if(questions.trim()){
    html+=`<details class="reveal"><summary>Открыть вопросы для самостоятельного повторения из исходного материала</summary><div class="reveal-content">${renderMarkdown("## Вопросы"+questions)}</div></details>`;
  }
  return html;
}
function renderHome(){
 const modules=pages.filter(p=>p.kind==="module");
 const completed=modules.filter(p=>progress.done.includes(p.id)).length;
 const resume=pages[Math.min(Number(progress.last)||0,pages.length-1)];
 const icons=["◈","◎","◇","⌁","↗","◉","▤","⌂","☁","✳","⬡","◌","↯","⇄","◷","⌘","✧"];
 const cards=modules.map((p,i)=>`<button class="module-card ${progress.done.includes(p.id)?"completed":""}" data-page="${p.index}"><span class="module-icon">${icons[i%icons.length]}</span><span><h3>${escapeHtml(pageShortTitle(p))}</h3><p>${escapeHtml((p.body.match(/Ориентир:\s*([^.\n]+)/)||[])[1]||"Учебный модуль")}</p><span class="card-meta">МОДУЛЬ ${moduleNumber(p)} ${progress.done.includes(p.id)?" · ПРОЙДЕН":" · ОТКРЫТ"}</span></span></button>`).join("");
 content.innerHTML=`<div class="fade-in">
 <div class="hero"><span class="hero-kicker">ПРАКТИЧЕСКИЙ КУРС · PCI DSS v4.0.1</span><h1>Безопасность —<br>часть каждой задачи.</h1><p>Основы информационной безопасности для сотрудников платёжного шлюза. Научитесь защищать данные, распознавать атаки и правильно действовать в неоднозначных ситуациях.</p><div class="hero-meta"><span>17 учебных разделов</span><span>Для всех сотрудников</span><span>Декабрь 2026</span></div><div class="hero-actions"><button class="btn btn-primary" id="resumeBtn">${progress.done.length?"Продолжить обучение":"Начать обучение"} <span>→</span></button><button class="btn btn-ghost" id="overviewBtn">Посмотреть программу</button></div></div>
 <div class="overview-stats"><div class="stat"><strong>${modules.length}</strong><span>учебных модулей</span></div><div class="stat"><strong>${completed}/${modules.length}</strong><span>модулей пройдено</span></div><div class="stat"><strong>${Math.round(completed/modules.length*100)}%</strong><span>общий прогресс</span></div></div>
 <div class="section-head"><div><h2>Программа курса</h2><p>Выберите модуль или продолжите с того места, где остановились.</p></div></div>
 <div class="module-grid">${cards}</div>
 </div>`;
 document.getElementById("resumeBtn").onclick=()=>go(progress.done.length?Math.min(Number(progress.last)||1,pages.length-1):1);
 document.getElementById("overviewBtn").onclick=()=>document.querySelector(".section-head").scrollIntoView({behavior:"smooth"});
 content.querySelectorAll(".module-card").forEach(b=>b.onclick=()=>go(Number(b.dataset.page)));
}
function renderPage(){
 if(current===0){renderHome();return}
 const p=pages[current];
 document.getElementById("crumbCurrent").textContent=pageShortTitle(p);
 let body=p.kind==="final"?renderFinal(p.body):p.kind==="module"?buildQuizCards(p.body):renderMarkdown(p.body);
 const isTrack=p.kind==="module"||p.kind==="intro";
 const headings=[...p.body.matchAll(/^##\s+(.+)$/gm)].map(m=>m[1]);
 const toc=headings.length?`<aside class="toc-box"><b>В ЭТОМ УРОКЕ</b>${headings.map((h,i)=>`<a href="#section-${i}">${escapeHtml(h)}</a>`).join("")}</aside>`:"";
 // Give rendered section headings stable anchors for the local lesson index.
 let hIndex=0;body=body.replace(/<h2>(.*?)<\/h2>/g,(m,t)=>`<h2 id="section-${hIndex++}">${t}</h2>`);
 const completed=progress.done.includes(p.id);
 content.innerHTML=`<div class="fade-in"><div class="page-head"><span class="page-kicker">${p.kind==="module"?"УЧЕБНЫЙ МОДУЛЬ "+moduleNumber(p):p.kind==="final"?"ЗАВЕРШЕНИЕ КУРСА":p.kind==="memo"?"БЫСТРАЯ ПАМЯТКА":p.kind==="glossary"?"СПРАВОЧНИК":"ВВЕДЕНИЕ"}</span><h1>${escapeHtml(pageShortTitle(p))}</h1><p>${p.kind==="module"?"Последовательно изучите материал и проверьте себя в конце урока.":p.kind==="final"?"Повторите ключевые темы и перейдите к итоговой форме.":"Материалы курса и полезные ориентиры."}</p><div class="lesson-meta"><span class="pill">${p.kind==="module"?"PCI DSS v4.0.1":"Учебный материал"}</span>${p.duration?`<span class="pill">◷ ${escapeHtml(p.duration)} минут</span>`:""}${completed?'<span class="pill">✓ Пройдено</span>':""}</div></div><div class="lesson-layout"><article class="lesson-body">${body}</article>${toc}</div>${isTrack?`<div class="lesson-actions"><label class="complete-label"><input type="checkbox" id="markDone" ${completed?"checked":""}> Отметить урок как пройденный</label><div class="page-nav"><button id="prevBtn" ${current===1?"disabled":""}>← Назад</button><button id="nextBtn">${current===pages.length-1?"К завершению":"Следующий урок →"}</button></div></div>`:`<div class="lesson-actions"><span class="complete-label">Материал курса</span><div class="page-nav"><button id="prevBtn">← Назад</button><button id="nextBtn">${current===pages.length-1?"На главную":"Продолжить →"}</button></div></div>`}</div>`;
 document.querySelectorAll(".copy-code").forEach(btn=>btn.addEventListener("click",()=>{const text=btn.nextElementSibling.textContent;navigator.clipboard?.writeText(text).then(()=>showToast("Код скопирован")).catch(()=>showToast("Не удалось скопировать код"))}));
 document.querySelectorAll(".quiz-card").forEach(card=>wireQuiz(card));
 const done=document.getElementById("markDone");
 if(done)done.addEventListener("change",()=>{setDone(p.id,done.checked);renderNav();showToast(done.checked?"Урок отмечен как пройденный":"Отметка о прохождении снята")});
 document.getElementById("prevBtn").onclick=()=>go(Math.max(0,current-1));
 document.getElementById("nextBtn").onclick=()=>go(current===pages.length-1?0:Math.min(pages.length-1,current+1));
 document.querySelectorAll(".lesson-body a[href^='#']").forEach(a=>a.addEventListener("click",e=>{e.preventDefault();document.querySelector(a.getAttribute("href"))?.scrollIntoView({behavior:"smooth"})}));
}
function wireQuiz(card){
 const answer=card.dataset.answer,buttons=[...card.querySelectorAll(".quiz-option")],feedback=card.querySelector(".quiz-feedback"),retry=card.querySelector(".quiz-retry");
 buttons.forEach(b=>b.addEventListener("click",()=>{
   if(card.dataset.answered)return;card.dataset.answered="1";
   const correct=b.dataset.letter===answer;
   b.classList.add(correct?"correct":"wrong");
   buttons.forEach(x=>{x.disabled=true;if(x.dataset.letter===answer)x.classList.add("correct")});
   feedback.classList.add("show");feedback.querySelector("b").textContent=correct?"Верно!":"Не совсем. Правильный ответ: "+answer+".";
   retry.classList.add("show");
 }));
 retry.addEventListener("click",()=>{delete card.dataset.answered;buttons.forEach(b=>{b.disabled=false;b.classList.remove("correct","wrong")});feedback.classList.remove("show");retry.classList.remove("show")});
}
function setDone(id,done){progress.done=done?[...new Set([...progress.done,id])]:progress.done.filter(x=>x!==id);saveProgress();updateProgress()}
function go(index){current=Math.max(0,Math.min(pages.length-1,index));progress.last=current;saveProgress();renderNav();renderPage();window.scrollTo({top:0,behavior:"smooth"});document.getElementById("sidebar").classList.remove("open")}
function reset(){
 if(!confirm("Сбросить весь прогресс курса? Отметки о пройденных уроках и последнее место обучения будут удалены."))return;
 progress={done:[],last:0};saveProgress();renderNav();renderPage();showToast("Прогресс сброшен");
}
function init(){
 splitPages(source);
 document.getElementById("resetProgress").addEventListener("click",reset);
 document.getElementById("menuToggle").addEventListener("click",()=>document.getElementById("sidebar").classList.toggle("open"));
 document.addEventListener("keydown",e=>{if(e.key==="Escape")document.getElementById("sidebar").classList.remove("open")});
 renderNav();renderPage();
}
init();
})();