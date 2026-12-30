"use strict";
const $=s=>document.querySelector(s), query=$("#query"), deck=$("#deck"), messages=$("#messages");
const icons=["chat","lens","file","check"];
const stages=["Консультант","Поиск по карточкам","Архивист","Проверка ответа"];
const idle=["Выделяет имена и время из вопроса.","Сопоставляет время с записями дела.","Выбирает ответ или уточнение.","Сверяет результат с исходной колодой."];
const examples=[["Где была горничная в 21:00?","Где был Петров в 21:15?"],["Где был доктор в 22:30?","Где был Савин в 22:30?"],["Где был Климов в 21:30?","Где был повар в 21:40?"]];
let decks=[],cards=[],memory={},log=[],busy=false,ready=false,people=[];
const node=(tag,text="",cls="")=>{const el=document.createElement(tag);el.className=cls;el.textContent=text;return el};
const icon=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>';
function portrait(n){
 const id=Number(deck.value)*3+n, female=[1,4].includes(id), cap=id===5||id===6;
 const [bg,shadow,skin]=[["#ddbc86","#684933","#f4ce98"],["#b6bca2","#665342","#e4bd8e"],["#9cb3ae","#4f473d","#dbb187"]][id%3];
 return '<svg class="portrait" viewBox="0 0 90 104" aria-hidden="true">'+
 '<rect width="90" height="104" fill="'+bg+'"/><circle cx="45" cy="46" r="37" fill="none" stroke="#fff4cc" stroke-width="1"/>'+
 '<path fill="#202c2b" d="M1 104L7 85Q12 78 31 73L34 63H57L61 73Q83 77 86 89L90 104Z"/>'+
 '<path fill="#f3dfb2" d="M30 71L45 104 61 71 50 66H38Z"/><path fill="#7e4834" d="M37 78L46 82 54 78V87L46 84 37 87Z"/>'+
 '<path fill="'+shadow+'" d="M33 53H56V71L45 79 33 70Z"/>'+
 (female?'<path fill="#332c24" d="M27 67Q4 65 17 42Q11 12 43 12Q76 8 73 43Q87 69 60 70L47 53Z"/>':'')+
 '<path fill="'+skin+'" d="M25 29Q39 12 62 28L64 45Q72 39 65 55L61 56Q58 67 47 71H42Q31 67 29 56L24 54Q19 40 26 44Z"/>'+
 '<path fill="'+shadow+'" opacity=".65" d="M27 36L40 30 35 41 41 45 38 47 32 47 36 58 45 69 39 68 29 57Z"/>'+
 '<path fill="#302b24" d="M25 45Q13 19 36 16Q57 3 66 27L63 47 58 33 53 26Q44 35 29 33Z"/>'+
 '<path stroke="#413329" stroke-width="1.8" fill="none" d="M31 43l9-1m9 0 9 1M34 46h4m13 0h4m-10 0-2 8h4M40 60h10"/>'+
 (!female&&id!==5?'<path fill="#3c3126" d="M34 60Q40 54 45 57Q52 55 56 60L46 59Z"/>':'')+
 (id===3||id===4?'<g fill="none" stroke="#362f27" stroke-width="1.6"><circle cx="36" cy="47" r="6"/><circle cx="54" cy="47" r="6"/><path d="M42 46h6"/></g>':'')+
 (cap?'<path fill="#18292c" d="M23 32L14 18Q44-2 76 18L66 32Q53 41 23 32Z"/><path stroke="#d7a24e" stroke-width="3" d="M24 28H66"/><circle cx="45" cy="19" r="5" fill="#d7a24e"/>':'')+
 (id===0?'<path fill="#605038" d="M10 31L24 25 29 10H59L65 25 80 31Z"/>':'')+
 (id===1||id===7?'<path fill="#f9edcc" d="M20 24Q10 10 29 10Q41-3 53 7Q76 6 69 23Q44 13 20 24Z"/>':'')+
 '<path fill="#40514c" d="M18 82L29 72 41 104 24 89 29 85ZM72 82L61 72 49 104 66 89 61 85Z"/></svg>';
}
function view(tab){
 $(".layout").dataset.view=tab;
 document.querySelectorAll("nav button").forEach(b=>b.classList.toggle("selected",b.dataset.tab===tab));
 if(tab==="talk")messages.scrollTop=messages.scrollHeight;
}
document.querySelectorAll("nav button").forEach(b=>b.onclick=()=>view(b.dataset.tab));
function displayPeople(){
 $("#count").textContent=people.length;
 $("#persons").replaceChildren();
 people.forEach((name,n)=>{
  const button=node("button","","record"), text=node("span");
  const parts=name.split(" ");
  text.append(node("strong",parts.slice(1).join(" ")||name),parts.length>1?parts[0]:"Персонаж");
  button.innerHTML=portrait(n);button.append(text);
  button.onclick=()=>{
   const details=$("#details");
   details.innerHTML=portrait(n);
   details.append(node("h3",name));
   cards.filter(c=>c.person===name).forEach(c=>{
    const row=node("p");row.append(node("label","Карточка № "+c.number+" · "+c.start+(c.start===c.end?"":" – "+c.end)),c.place);details.append(row)
   });
   $("#askPerson").onclick=()=>{$("dialog").close();view("talk");query.value=memory.people?name:"Где "+name+" в ";query.focus()};
   $("dialog").showModal();
  };
  $("#persons").append(button);
 });
}
$("#close").onclick=()=>$("dialog").close();
function highlight(list){
 document.querySelectorAll(".record").forEach((el,i)=>el.classList.toggle("chosen",list.includes(people[i])));
}
function message(text,kind=""){
 const el=node("div","","msg "+kind), title=node("div","","userline");
 title.innerHTML=kind==="mine"?"Ведущий":icon("train")+"Помощник";
 el.append(title,node("div",text,"bubble"));messages.append(el);messages.scrollTop=messages.scrollHeight;return el;
}
function choices(items){
 $("#options").replaceChildren();
 items.forEach(item=>{const b=node("button",item);b.onclick=()=>{query.value=item;$("form").requestSubmit()};$("#options").append(b)});
}
function timeline(){
 $("#trace").replaceChildren();
 stages.forEach((name,i)=>{
  const el=node("div","","step");el.id="step"+i;el.innerHTML="<i>"+icon(icons[i])+"</i>";
  el.append(node("b",name),node("p",idle[i]));$("#trace").append(el);
 });
}
function step(n,text,state="done"){
 const el=$("#step"+n);el.className="step "+state;el.querySelector("p").textContent=text;
}
function remember(){
 $("#memo").textContent=[...(memory.people||[]),memory.time].filter(Boolean).join(" · ")||"Нет сохранённых уточнений";
}
function lock(flag){
 busy=flag;
 for(const id of ["#resetBtn","#importBtn","#deck","#askPerson"])$(id).disabled=flag;
 $("#submit").disabled=flag||!ready;query.disabled=flag||!ready;
 $("#download").disabled=!log.length||flag;
}
function reset(){
 cards=decks[deck.value];people=[...new Set(cards.map(c=>c.person))];
 memory={};log=[];messages.replaceChildren();query.value="";query.style.height="auto";
 displayPeople();timeline();remember();lock(false);
 message(ready?"Я помогу проверить алиби по карточкам дела. Назовите персонажа и время, а я найду запись или уточню детали.":"Для работы чата задайте OPENROUTER_API_KEY или добавьте API.key рядом с папкой oxford. Затем перезапустите сервер.");
 choices(ready?(examples[deck.value]||["Где "+people[0]+" в "+cards[0].start+"?"]):[]);
 $("#notice").textContent="";
}
$("#resetBtn").onclick=()=>{reset();view("talk")};
deck.onchange=()=>{reset();view("talk")};
$("#importBtn").onclick=()=>$("#upload").click();
$("#upload").onchange=async e=>{
 const file=e.target.files[0];if(!file)return;
 try{
  if(file.size>100000)throw Error();
  const data=JSON.parse(await file.text());
  const clock=t=>typeof t==="string"&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t);
  if(!Array.isArray(data)||!data.length||new Set(data.map(c=>c.number)).size!==data.length||
   !data.every(c=>Number.isSafeInteger(c.number)&&c.number>0&&clock(c.start)&&clock(c.end)&&c.start<=c.end&&
    [c.person,c.place].every(x=>typeof x==="string"&&x.trim()&&x.length<=160)))throw Error();
  if(busy)return;
  decks[3]=data;deck.options[3]=new Option(file.name,"3");deck.value="3";reset();view("talk");
 }catch{$("#notice").textContent="Нужен JSON до 100 КБ по образцу case2.json. Проверьте поля и время."}
 finally{e.target.value=""}
};
$("#download").onclick=()=>{
 const link=node("a");link.href=URL.createObjectURL(new Blob([log.map(x=>JSON.stringify(x)).join("\n")+"\n"],{type:"application/x-ndjson"}));
 link.download="oxford-session.jsonl";link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
};
query.onkeydown=e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing){e.preventDefault();$("form").requestSubmit()}};
query.oninput=()=>{query.style.height="auto";query.style.height=query.scrollHeight+"px"};
function update(stage,d){
 switch(stage){
 case "start":step(0,"Разбирает вопрос…","live");break;
 case "consultant":step(0,d.message);highlight(d.people);step(1,"Проверяет записи…","live");break;
 case "locate":
  step(1,d.people.length>1?"Кандидатов: "+d.people.length+". Нужно уточнение.":!d.people.length?"Персонаж не найден.":!d.time?"Не указано время.":d.matches.length?"Совпадения: "+d.matches.map(c=>"№ "+c.number+" ("+c.start+(c.start===c.end?"":"–"+c.end)+")").join(", "):"На "+d.time+" записей нет.");
  step(2,"Изучает поручение консультанта…","live");break;
 case "archivist":step(2,({answer:"Предложил подтвердить место.",gap:"Обнаружил пробел в данных.",person:"Запросил имя персонажа.",time:"Запросил время.",conflict:"Нашёл несколько записей."})[d.action]||"Подготовил ответ.");step(3,"Сверяет ответ…","live");break;
 case "error":throw Error(d);
 case "done":
  step(3,d.accepted?"Ответ соответствует исходным карточкам.":"Формулировка заменена на проверенную.");
  log.push(d);memory=d.memory_after;remember();message(d.reply);
  choices(d.action==="person"?(memory.people.length?memory.people:people).slice(0,4):[]);break;
 }
}
$("form").onsubmit=async e=>{
 e.preventDefault();const q=query.value.trim();if(!q||busy||!ready)return;
 lock(true);choices([]);message(q,"mine");query.value="";query.style.height="auto";
 const wait=message("Консультант разбирает вопрос…");timeline();highlight([]);
 try{
  const response=await fetch("/turn",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({cards,memory,query:q})});
  if(!response.ok)throw Error("Проверьте размер и формат дела.");
  const reader=response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf="",complete=false;
  while(true){
   const part=await reader.read();if(part.done)break;
   buf+=part.value;
   const lines=buf.split("\n");buf=lines.pop();
   for(const line of lines){
    const {stage,data}=JSON.parse(line);
    if(stage==="locate")wait.lastChild.textContent="Архивист проверяет карточки…";
    if(stage==="done"){wait.remove();complete=true}
    update(stage,data);
   }
  }
  if(!complete)throw Error("Соединение прервано.");
 }catch(err){
  wait.remove();message(err instanceof TypeError?"Сервер недоступен. Перезапустите приложение.":err.message,"error");
  document.querySelectorAll(".live").forEach(el=>{el.classList.remove("live");el.querySelector("p").textContent="Запрос прерван."});
  query.value=q;
 }finally{lock(false);if($(".layout").dataset.view==="talk"&&innerWidth>870)query.focus()}
};
lock(true);
fetch("/config").then(r=>r.json()).then(data=>{
 decks=data.decks;ready=data.ready;$("#model").textContent=data.model;
 $("#status").textContent=ready?"OpenRouter":"Нет ключа";$("#status").classList.toggle("off",!ready);reset()
}).catch(()=>message("Не удалось загрузить дела. Перезапустите сервер.","error"));
