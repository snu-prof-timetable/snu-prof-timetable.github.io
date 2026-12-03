"use strict";
const $ = id => document.getElementById(id);
const icons = {
  search:'<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>',
  grid:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M9 9v11m6-11v11"/>',
  list:'<path d="M8 6h12M8 12h12M8 18h12M4 6h.1M4 12h.1M4 18h.1"/>',
  book:'<path d="M3 5c3-1 6-1 9 2 3-3 6-3 9-2v14c-4-1-6-1-9 1-3-2-5-2-9-1zM12 7v13"/>'
};
const icon = key => `<svg aria-hidden="true" viewBox="0 0 24 24">${icons[key]}</svg>`;
const esc = value => String(value).replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const dayNames = "월화수목금토일";
const clock = m => `${String(Math.floor(m/60)).padStart(2,"0")}:${String(m%60).padStart(2,"0")}`;
const countFmt = n => n.toLocaleString("ko-KR");
const normalize = v => v.toLocaleLowerCase().replace(/\s/g,"");
const byName = new Intl.Collator("ko");
const unitKey = (name,college,dept) => JSON.stringify([name,college,dept]);
const deptLabel = p => [p.college,p.dept!==p.college?p.dept:""].filter(Boolean).join(" / ");
const linkedUnits = new Map();
if(FACULTY_LINKS.term===COURSE_DATA.term){
  for(const profile of FACULTY_LINKS.profiles){
    for(const [college,dept] of profile.units){
      linkedUnits.set(unitKey(profile.name,college,dept),profile);
    }
  }
}
const linkedCourses = new Map();
const ambiguousUnits = new Map();
const courseNotes = new Map();
if(COURSE_LINKS.term===COURSE_DATA.term){
  for(const note of COURSE_LINKS.notes)courseNotes.set(JSON.stringify([note.name,...note.course]),note);
  for(const profile of COURSE_LINKS.profiles){
    for(const [code,section] of profile.courses){
      linkedCourses.set(JSON.stringify([profile.name,code,section]),profile);
    }
  }
  for(const entry of COURSE_LINKS.ambiguous){
    for(const [college,dept] of entry.units){
      ambiguousUnits.set(unitKey(entry.name,college,dept),entry);
    }
  }
}
const groups = new Map();
const departments=new Map();
const departmentProfessors=new Map();
const rankingEntries=[];
for(const [name,college,dept,title,code,section,time,status,subtitle,degree,englishName="",types=""] of [...COURSE_DATA.rows,...(COURSE_DATA.unassigned||[])]){
  const id=JSON.stringify([college,dept]);
  const unit={id,college,dept,search:normalize([name,college,dept].join(" ")),offered:status==="설강"};
  if(status==="설강")departments.set(id,unit);
  const course={title,code,section,time,status,subtitle,degree,englishName,meetings:readMeetings(time,types),unit,note:courseNotes.get(JSON.stringify([name,code,section]))};
  if(!name){rankingEntries.push({course,person:null});continue}
  const originalKey=unitKey(name,college,dept);
  const exact=linkedCourses.get(JSON.stringify([name,code,section]));
  const ambiguous=ambiguousUnits.get(originalKey);
  const profile=linkedUnits.get(originalKey);
  let key=profile?unitKey(name,...profile.units[0]):originalKey;
  let label="", proofs=profile?.proofs||[];
  if(exact){
    key=exact.anchor?unitKey(name,...exact.anchor):JSON.stringify([name,"profile",exact.id,"course"]);
    label=exact.label;
    proofs=exact.proofs;
  }else if(ambiguous){
    key=JSON.stringify([name,"unassigned",ambiguous.id,"course"]);
    label="담당 미확인";
    proofs=ambiguous.proofs;
  }
  if(!groups.has(key))groups.set(key,{key,name,label,englishNames:new Set(),units:new Map(),proofs:[],courses:[]});
  const person=groups.get(key);
  if(englishName)person.englishNames.add(englishName);
  if(label)person.label=label;
  for(const proof of proofs)if(!person.proofs.includes(proof))person.proofs.push(proof);
  if(!person.units.has(originalKey))person.units.set(originalKey,unit);
  course.unit=person.units.get(originalKey);
  if(status==="설강")course.unit.offered=true;
  person.courses.push(course);
  rankingEntries.push({course,person});
  if(status==="설강"&&!course.note&&!label.includes("미확인")){
    if(!departmentProfessors.has(id))departmentProfessors.set(id,new Set());
    departmentProfessors.get(id).add(person.key);
  }
}
const people = Array.from(groups.values()).sort((a,b)=>byName.compare(a.name,b.name)||byName.compare(a.key,b.key));
const repeatedNames=new Set(), seenNames=new Set();
for(const person of people){
  if(seenNames.has(person.name))repeatedNames.add(person.name);
  seenNames.add(person.name);
}
let mode="grid", visible=[], limit=50;
let selected=people.find(p=>p.courses.some(c=>c.status==="설강"&&c.meetings.length));
let courses=[];
const visibleUnits=p=>Array.from(p.units.values()).filter(unit=>$("closed").checked||unit.offered);
const unitLabels=p=>visibleUnits(p).map(deptLabel).join(", ");
const personLabel=p=>p.label?`${p.name} (${p.label})`:p.name;
const degreeLabel=c=>c.degree==="학사"?"학부":c.degree?`대학원 (${c.degree})`:"과정 미기재";
function courseCount(items){
  const undergrad=items.filter(c=>c.degree==="학사").length;
  const graduate=items.filter(c=>c.degree&&c.degree!=="학사").length;
  return [undergrad&&`학부 ${undergrad}강좌`,graduate&&`대학원 ${graduate}강좌`,items.length-undergrad-graduate&&`과정 미기재 ${items.length-undergrad-graduate}강좌`].filter(Boolean).join(" / ");
}
const displayCourse = c => `${c.title} (${c.section}강좌)`;
const active = c => $("closed").checked||c.status==="설강";
const times = c => c.meetings.map(s=>`${dayNames[s.day]} ${clock(s.start)}~${clock(s.end)}`).join("\n")||c.time||"시간 미기재";
function filter(){
  const query=normalize($("query").value), college=$("college").value, dept=$("searchDept").value;
  const scope=$("scope").value;
  const matches=(p,unit)=>!query||(scope==="all"?unit.search:normalize(scope==="name"?p.name:unit.dept)).includes(query)||
    (scope!=="dept"&&Array.from(p.englishNames).some(name=>normalize(name).includes(query)));
  visible=people.filter(p=>visibleUnits(p).some(unit=>(!college||unit.college===college)&&(!dept||unit.id===dept)&&matches(p,unit)));
  if(!visible.includes(selected))selected=visible[0];
  limit=50;$("directory").scrollTop=0;
  renderDirectory();renderDetail();
}
function renderDirectory(){
  const term=$("query").value.trim();
  $("resultsTitle").innerHTML=term?`<em>‘${esc(term)}’</em> 검색 결과`:"교수 검색 결과";
  $("count").innerHTML=`검색 결과 <strong>${countFmt(visible.length)}</strong>건`;
  $("directory").innerHTML=visible.slice(0,limit).map((p,i)=>`<button class="person" data-person="${i}" aria-current="${p===selected}"><span><strong>${esc(personLabel(p))}</strong>${repeatedNames.has(p.name)&&p.englishNames.size?`<small lang="en">${esc([...p.englishNames].join(" / "))}</small>`:""}<small>${esc(unitLabels(p))}</small></span></button>`).join("")+
    (visible.length>limit?'<button class="more" id="more">더 보기</button>':"")+
    (!visible.length?'<p class="empty">검색 조건에 맞는 교수가 없습니다.</p>':"");
}
function dayBlocks(events,start,hours){
  const clusters=[];
  for(const item of events.sort((a,b)=>a.start-b.start||b.end-a.end)){
    let cluster=clusters.at(-1);
    if(!cluster||item.start>=cluster.end){cluster={items:[],ends:[],end:item.end};clusters.push(cluster)}
    let lane=cluster.ends.findIndex(end=>end<=item.start);
    if(lane<0)lane=cluster.ends.length;
    cluster.ends[lane]=item.end;cluster.end=Math.max(cluster.end,item.end);cluster.items.push({...item,lane});
  }
  return clusters.map(g=>g.items.map(e=>{
    const c=courses[e.index],width=100/g.ends.length;
    return `<button class="slot c${e.index%5}" data-course="${e.index}" title="${esc(displayCourse(c))} ${clock(e.start)}~${clock(e.end)}" style="left:calc(${width*e.lane}% + 2px);width:calc(${width}% - 4px);top:calc(${100*(e.start-start)/(hours*60)}% + 1px);height:calc(${100*(e.end-e.start)/(hours*60)}% - 2px)"><strong>${c.status==="설강"?"":"[폐강대상] "}${esc(c.title)}</strong><small>${clock(e.start)}~${clock(e.end)}</small></button>`;
  }).join("")).join("");
}
function grid(){
  const events=courses.flatMap((c,index)=>c.meetings.map(m=>({...m,index})));
  const missing=courses.map((c,i)=>!c.meetings.length?`<button data-course="${i}">${esc(displayCourse(c))}</button>`:"").filter(Boolean);
  if(!events.length)return '<p class="empty">주간 시간표에 표시할 수업 시간이 없습니다.</p>'+list();
  const start=Math.min(9,Math.floor(Math.min(...events.map(e=>e.start))/60))*60;
  const hours=Math.max(17,Math.ceil(Math.max(...events.map(e=>e.end))/60))-start/60;
  const days=Math.max(5,...events.map(e=>e.day+1));
  const names=dayNames.slice(0,days).split("");
  const axis=Array.from({length:hours},(_,i)=>`<span style="top:${i*100/hours}%">${clock(start+i*60)}</span>`).join("");
  return `<div class="scroll" tabindex="0" aria-label="주간 시간표"><div class="grid" style="--days:${days};--hours:${hours}"><div class="days"><span>시간</span>${names.map(d=>`<span>${d}</span>`).join("")}</div><div class="bodygrid"><div class="axis">${axis}</div>${names.map((_,d)=>`<div class="col">${dayBlocks(events.filter(e=>e.day===d),start,hours)}</div>`).join("")}</div></div></div>
  <div class="legend">${courses.map((c,i)=>c.meetings.length?`<span class="c${i%5}">${esc(displayCourse(c))}</span>`:"").join("")}</div>
  ${missing.length?`<div class="unplaced">시간 미기재 ${missing.length}강좌<br>${missing.join(" ")}</div>`:""}`;
}
function list(){return courses.map((c,i)=>`<button data-course="${i}" class="course c${i%5}"><small>${esc(degreeLabel(c))} / ${esc(deptLabel(c.unit))} / ${esc(c.code)} / ${esc(c.section)}강좌 / ${esc(c.status)}</small><strong>${esc(c.title)}</strong><span>${esc(times(c)).replace(/\n/g,"<br>")}</span></button>`).join("")}
function evidence(person){
  if(!person.proofs.length){
    const sameName=people.some(p=>p!==person&&p.name===person.name&&visibleUnits(p).length);
    return sameName?'<p class="source-note">같은 이름의 다른 항목이 있습니다. 이 항목은 개설학과 기준으로 표시합니다.</p>':"";
  }
  const rows=person.proofs.map(([reason,urls])=>{
    const links=urls.map(url=>`<a href="${esc(url)}" target="_blank" rel="noopener">${esc(new URL(url).hostname)}</a>`).join(" / ");
    return `<li>${esc(reason)}<br>${links}</li>`;
  }).join("");
  return `<details class="evidence"><summary>교수 구분 근거</summary><ul>${rows}</ul></details>`;
}
function renderDetail(){
  if(!selected){$("detail").innerHTML='<p class="empty">교수를 선택하면 이곳에 시간표가 표시됩니다.</p>';return}
  courses=selected.courses.filter(active).sort((a,b)=>Number(!a.meetings.length)-Number(!b.meetings.length)||byName.compare(a.title,b.title)||byName.compare(a.section,b.section));
  const total=weeklyMinutes(selected.courses.filter(c=>c.status==="설강"&&!c.note).flatMap(c=>c.meetings));
  const summary=selected.label.includes("미확인")?"":total?` / 전체 과정 주간 수업 시간 ${formatDuration(total)}`:" / 주간 수업 시간 미기재";
  $("detail").innerHTML=`<div class="identity"><div><h2>${esc(personLabel(selected))}${selected.label==="담당 미확인"?"":"<small>교수</small>"}</h2><p>${esc(unitLabels(selected))} / ${courseCount(courses)}${summary}</p></div></div>${evidence(selected)}
  <div class="view"><div class="viewhead"><h3 class="viewtitle">${mode==="grid"?"주간 시간표":"강좌 목록"}</h3><div class="switch"><button data-view="grid" aria-pressed="${mode==="grid"}">${icon("grid")}시간표</button><button data-view="list" aria-pressed="${mode==="list"}">${icon("list")}목록</button></div></div>${mode==="grid"?grid():list()}</div>`;
}
function openCourse(i){
  const c=courses[i];
  const timetable=c.meetings.map(m=>`${dayNames[m.day]} ${clock(m.start)}~${clock(m.end)} ${m.kind}`.trim()).join("\n");
  const fields=[["교과목번호",`${c.code} (${c.section}강좌)`],["이수과정",degreeLabel(c)],["개설대학 및 학과",deptLabel(c.unit)],["주담당교수",personLabel(selected)],["수업 시간",timetable||times(c)],["개설 상태",c.status]];
  fields.push(["분반 주간 수업 시간",c.meetings.length?formatDuration(weeklyMinutes(c.meetings)):"수업 시간 미기재"]);
  if(c.englishName&&c.englishName!==selected.name)fields.splice(4,0,["영문 편람 표기",c.englishName]);
  const note=c.note?`<p class="source-note">${esc(c.note.text)} <a href="${esc(c.note.url)}" target="_blank" rel="noopener">강의계획서</a></p>`:"";
  $("dialogbody").innerHTML=`<div class="eyebrow">강좌 상세</div><h2 class="dialogtitle" id="courseTitle">${esc(c.title)}</h2>${c.subtitle?`<p>${esc(c.subtitle)}</p>`:""}<dl>${fields.map(([k,v])=>`<dt>${k}</dt><dd>${esc(v)}</dd>`).join("")}</dl>${note}`;
  $("dialog").setAttribute("aria-labelledby","courseTitle");$("dialog").showModal();
}
const rankingMetrics={
  sections:{title:"강좌 수",unit:"강좌",help:"같은 교과목의 분반을 각각 한 강좌로 셉니다."},
  subjects:{title:"교과목 수",unit:"과목",help:"교과목번호가 같으면 여러 분반을 맡아도 한 과목으로 셉니다."},
  hours:{title:"주간 수업 시간",unit:"",help:"시간표에 적힌 강의, 실습, 실기를 모두 더합니다. 같은 교수의 시간이 겹치면 한 번만 셉니다."},
  units:{title:"개설 단위 수",unit:"곳",help:"강좌를 개설한 대학과 학과의 조합을 셉니다. 학과가 비어 있으면 해당 대학을 한 곳으로 셉니다."}
};
const rankingCache=new Map();
const rankingPageSize=30;
let rankingMetric="sections", rankingMode="people", rankingLimit=rankingPageSize, rankingRows=[];
let localPage=location.href;
const hosted=location.protocol==="https:"||location.protocol==="http:";
const currentUrl=()=>new URL(hosted?location.href:localPage);
function setUrl(url,push=false){
  if(hosted){
    if(push)history.pushState(null,"",url);
    else history.replaceState(null,"",url);
  }else localPage=url.href;
}

function rankingStats(level,mode="people",dept=""){
  const key=JSON.stringify([level,mode]);
  if(!rankingCache.has(key))rankingCache.set(key,collectRankingRows(rankingEntries,level,mode==="departments"));
  const rows=rankingCache.get(key);
  if(!dept||mode==="departments")return rows;
  const members=departmentProfessors.get(dept);
  return rows.filter(row=>members?.has(row.person.key));
}
function rankName(row){
  return row.person?personLabel(row.person):row.unit.dept||row.unit.college;
}
function formatDuration(score){
  const hours=Math.floor(score/60), minutes=score%60;
  return [hours&&countFmt(hours)+"시간",minutes&&minutes+"분"].filter(Boolean).join(" ")||"0분";
}
const rankScore=(score,metric)=>metric==="hours"?formatDuration(score):countFmt(score);
function setRankScope(){
  const byDept=rankingMode==="departments";
  $("rankingDeptFilter").hidden=byDept;
  const unitButton=$("rankingPage").querySelector('[data-metric="units"]');
  unitButton.hidden=byDept;
  if(unitButton.hidden&&rankingMetric==="units")rankingMetric="sections";
  for(const button of $("rankingPage").querySelectorAll("[data-ranking-mode]")){
    button.setAttribute("aria-pressed",String(rankingMode===button.dataset.rankingMode));
  }
}
function renderRanking(){
  setRankScope();
  const byDept=rankingMode==="departments", dept=byDept?"":$("rankingDept").value;
  const stats=rankingStats($("rankingLevel").value,rankingMode,dept);
  $("rankingHeading").textContent=byDept?"학과 랭킹":"교수 랭킹";
  for(const button of $("rankingPage").querySelectorAll("[data-metric]")){
    const metric=button.dataset.metric;
    button.setAttribute("aria-pressed",String(metric===rankingMetric));
    const maximum=stats.reduce((highest,row)=>Math.max(highest,row[metric]),0);
    button.querySelector("[data-leading]").textContent=maximum?rankScore(maximum,metric)+rankingMetrics[metric].unit:"집계 없음";
  }
  const metric=rankingMetrics[rankingMetric];
  const unit=departments.get(dept);
  $("rankingTitle").textContent=(unit?(unit.dept||unit.college)+" 담당 교수 ":"")+metric.title+" 순위";
  const departmentScope=unit?"이 학과에서 수업을 맡은 교수의 다른 학과 강좌도 포함합니다. ":"";
  const scopeHelp=byDept?"담당 교수 미정 분반도 개설 학과에 포함합니다. 학과가 비어 있으면 대학 단위로 표시합니다.":"설강 분반 중 담당 교수를 구분한 강좌를 집계합니다.";
  if(rankingMetric==="hours"){
    const included=stats.reduce((n,row)=>n+row.timed,0), total=stats.reduce((n,row)=>n+row.sections,0);
    const scope=byDept?"학과 전체":"담당 교수를 구분한";
    $("rankingHelp").textContent=departmentScope+metric.help+` ${scope} ${countFmt(total)}분반 중 시간이 기재된 ${countFmt(included)}분반을 반영했습니다.`;
  }else $("rankingHelp").textContent=departmentScope+metric.help+" "+scopeHelp+" 동점은 공동 순위입니다.";
  rankingRows=stats.filter(row=>row[rankingMetric]>0).sort((a,b)=>b[rankingMetric]-a[rankingMetric]||byName.compare(rankName(a),rankName(b))||byName.compare(a.person?.key||a.unit.id,b.person?.key||b.unit.id));
  renderRankingList();
}
function renderRankingList(){
  let place=0;
  const unit=rankingMetrics[rankingMetric].unit;
  $("rankingList").innerHTML=rankingRows.slice(0,rankingLimit).map((row,i)=>{
    const score=row[rankingMetric];
    if(i===0||score!==rankingRows[i-1][rankingMetric])place=i+1;
    const tied=place!==i+1||rankingRows[i+1]?.[rankingMetric]===score;
    const subtitle=row.person?row.unitNames:[row.unit.college,row.unit.dept?"":"학과 미기재",`설강 ${countFmt(row.sections)}분반`].filter(Boolean).join(" / ");
    return `<li value="${place}"><button type="button" class="rank-row" data-rank-index="${i}"><span class="rank-place" aria-label="${tied?"공동 ":""}${place}위">${place}<small>위</small></span><span class="rank-person"><strong>${esc(rankName(row))}</strong><small>${esc(subtitle)}</small></span><span class="rank-score"><strong>${rankScore(score,rankingMetric)}</strong><small>${unit}</small></span></button></li>`;
  }).join("");
  $("rankingMore").hidden=rankingLimit>=rankingRows.length;
  $("rankingEmpty").hidden=rankingRows.length>0;
  $("rankingEmpty").textContent=rankingMetric==="hours"?"이 조건에서 집계할 수 있는 수업 시간이 없습니다.":"이 조건에 해당하는 설강 강좌가 없습니다.";
}
function restorePage(){
  const url=currentUrl(), ranking=url.hash==="#ranking";
  $("rankingPage").hidden=!ranking;
  $("searchPage").hidden=ranking;
  $("all").setAttribute("aria-pressed",String(!ranking));
  $("rankings").setAttribute("aria-pressed",String(ranking));
  const query=ranking?"":url.searchParams.get("q")||"";
  if($("query").value!==query)$("query").value=query;
  if(ranking){
    const metric=url.searchParams.get("metric"), level=url.searchParams.get("level");
    rankingMetric=Object.hasOwn(rankingMetrics,metric)?metric:"sections";
    rankingMode=url.searchParams.get("view")==="departments"?"departments":"people";
    const dept=JSON.stringify([url.searchParams.get("college"),url.searchParams.get("dept")||""]);
    $("rankingDept").value=rankingMode==="people"&&departments.has(dept)?dept:"";
    $("rankingLevel").value=["ug","grad"].includes(level)?level:"all";
    renderRanking();
  }else{
    $("college").value=url.searchParams.get("school")||"";
    $("closed").checked=url.searchParams.get("closed")==="1";
    populateSearchDepts(url.searchParams.get("unit")||"");
    selected=groups.get(url.searchParams.get("profile"))||selected;
    filter();
  }
}
function searchUrl(query){
  const url=currentUrl();
  url.hash="";
  for(const key of ["metric","level","view","college","dept","profile","q"])url.searchParams.delete(key);
  for(const [key,value] of [["school",$("college").value],["unit",$("searchDept").value],["closed",$("closed").checked?"1":""]]){
    if(value)url.searchParams.set(key,value);else url.searchParams.delete(key);
  }
  if(query)url.searchParams.set("q",query);
  return url;
}
function updateSearch(){
  const url=searchUrl($("query").value);
  if($("rankingPage").hidden){
    setUrl(url);
    filter();
  }else{
    setUrl(url,true);
    restorePage();
  }
}
function rankingUrl(){
  const url=currentUrl();
  url.hash="ranking";
  for(const key of ["school","unit","closed"])url.searchParams.delete(key);
  url.searchParams.delete("profile");
  if(rankingMetric==="sections")url.searchParams.delete("metric");else url.searchParams.set("metric",rankingMetric);
  const level=$("rankingLevel").value;
  if(level==="all")url.searchParams.delete("level");else url.searchParams.set("level",level);
  const byDept=rankingMode==="departments";
  if(byDept)url.searchParams.set("view","departments");else url.searchParams.delete("view");
  const unit=!byDept&&departments.get($("rankingDept").value);
  if(unit){url.searchParams.set("college",unit.college);url.searchParams.set("dept",unit.dept)}
  else{url.searchParams.delete("college");url.searchParams.delete("dept")}
  return url;
}
function updateRanking(push=false){
  rankingLimit=rankingPageSize;
  setRankScope();
  setUrl(rankingUrl(),push);
  renderRanking();
}
const sortUnits=(a,b)=>byName.compare(a.college,b.college)||byName.compare(a.dept,b.dept);
function appendDepartments(select,units){
  let optgroup;
  for(const unit of units){
    if(optgroup?.label!==unit.college){
      optgroup=document.createElement("optgroup");
      optgroup.label=unit.college;
      select.append(optgroup);
    }
    optgroup.append(new Option(unit.dept||unit.college+" (학과 미기재)",unit.id));
  }
}
appendDepartments($("rankingDept"),[...departments.values()].sort(sortUnits));
const allSearchUnits=new Map();
for(const person of people)for(const unit of person.units.values()){
  if(unit.offered||!allSearchUnits.has(unit.id))allSearchUnits.set(unit.id,unit);
}
const searchUnits=[...allSearchUnits.values()].sort(sortUnits);
function populateSearchDepts(previous){
  const select=$("searchDept"), college=$("college").value;
  const units=searchUnits.filter(unit=>(!college||unit.college===college)&&(unit.offered||$("closed").checked));
  select.replaceChildren(new Option("전체 학과",""));
  appendDepartments(select,units);
  select.value=units.some(unit=>unit.id===previous)?previous:"";
}
$("term").textContent=$("footterm").textContent=$("rankingTerm").textContent=COURSE_DATA.term;
document.querySelectorAll("[data-icon]").forEach(e=>e.innerHTML=icon(e.dataset.icon));
for(const c of [...new Set(COURSE_DATA.rows.map(row=>row[1]))].filter(Boolean).sort(byName.compare))$("college").add(new Option(c,c));
$("query").oninput=updateSearch;
$("college").onchange=$("closed").onchange=()=>{
  populateSearchDepts($("searchDept").value);
  updateSearch();
};
$("searchDept").onchange=updateSearch;
$("scope").onchange=filter;
$("searchform").onsubmit=e=>{e.preventDefault();updateSearch()};
$("filters").onclick=()=>{
  const fromRanking=!$("rankingPage").hidden;
  if(fromRanking)updateSearch();
  const panel=$("options");
  panel.hidden=fromRanking?false:!panel.hidden;
  $("filters").setAttribute("aria-expanded",String(!panel.hidden));
  if(!panel.hidden)$("closed").focus();
};
$("all").onclick=()=>{
  if($("rankingPage").hidden)return;
  setUrl(searchUrl(currentUrl().searchParams.get("q")),true);
  restorePage();
};
$("rankings").onclick=()=>{
  if(!$("rankingPage").hidden)return;
  setUrl(rankingUrl(),true);
  restorePage();
};
$("rankingPage").querySelectorAll("[data-metric]").forEach(button=>{
  button.onclick=()=>{rankingMetric=button.dataset.metric;updateRanking()};
});
$("rankingPage").querySelectorAll("[data-ranking-mode]").forEach(button=>{
  button.onclick=()=>{
    if(button.dataset.rankingMode===rankingMode)return;
    rankingMode=button.dataset.rankingMode;
    $("rankingDept").value="";
    updateRanking(true);
  };
});
$("rankingDept").onchange=$("rankingLevel").onchange=()=>updateRanking();
$("rankingMore").onclick=()=>{
  const firstNew=rankingLimit;
  rankingLimit+=rankingPageSize;
  renderRankingList();
  $("rankingList").querySelector(`[data-rank-index="${firstNew}"]`)?.focus({preventScroll:true});
};
$("rankingList").onclick=e=>{
  const button=e.target.closest("[data-rank-index]");
  if(!button)return;
  const row=rankingRows[Number(button.dataset.rankIndex)];
  if(rankingMode==="departments"){
    rankingMode="people";
    $("rankingDept").value=row.unit.id;
    updateRanking(true);
    $("rankingTitle").tabIndex=-1;
    $("rankingTitle").focus();
    return;
  }
  selected=row.person;
  $("scope").value="name";$("college").value="";$("searchDept").value="";$("closed").checked=false;
  const url=searchUrl(selected.name);
  if(repeatedNames.has(selected.name))url.searchParams.set("profile",selected.key);
  setUrl(url,true);
  restorePage();
  $("detail").tabIndex=-1;
  $("detail").focus({preventScroll:true});
  $("detail").scrollIntoView({block:"nearest"});
};
window.addEventListener("popstate",restorePage);
$("directory").onclick=e=>{
  const b=e.target.closest("button");if(!b)return;
  if(b.id==="more"){const next=limit;limit+=50;renderDirectory();$("directory").querySelector(`[data-person="${next}"]`)?.focus();return}
  selected=visible[Number(b.dataset.person)];renderDirectory();renderDetail();
  $("directory").querySelector('[aria-current=true]')?.focus({preventScroll:true});
  if(matchMedia("(max-width:680px)").matches)$("detail").scrollIntoView({block:"start"});
};
$("detail").onclick=e=>{
  const b=e.target.closest("button");if(!b)return;
  if(b.dataset.view){mode=b.dataset.view;renderDetail();$("detail").querySelector(`[data-view="${mode}"]`).focus()}
  else if(b.hasAttribute("data-course"))openCourse(Number(b.dataset.course));
};
$("close").onclick=()=>$("dialog").close();$("dialog").onclick=e=>{if(e.target===$("dialog"))$("dialog").close()};
restorePage();
