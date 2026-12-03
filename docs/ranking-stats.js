"use strict";

function readMeetings(time, types=""){
  const periods=time.split("/"), kinds=types.split("/");
  const meetings=[];
  for(const [index,period] of periods.entries()){
    for(const match of period.matchAll(/([월화수목금토일])\((\d\d):(\d\d)~(\d\d):(\d\d)\)/g)){
      // A type describes exactly one slash-delimited period in the Korean export.
      const kind=periods.length===kinds.length&&period.trim()===match[0]?kinds[index].trim():"";
      const start=Number(match[2])*60+Number(match[3]), end=Number(match[4])*60+Number(match[5]);
      if(end>start)meetings.push({day:"월화수목금토일".indexOf(match[1]),start,end,kind});
    }
  }
  return meetings;
}

function weeklyMinutes(intervals){
  let total=0, day=-1, lastEnd=0;
  for(const slot of [...intervals].sort((a,b)=>a.day-b.day||a.start-b.start)){
    if(slot.day!==day){day=slot.day;lastEnd=0}
    total+=Math.max(0,slot.end-Math.max(slot.start,lastEnd));
    lastEnd=Math.max(lastEnd,slot.end);
  }
  return total;
}

function collectRankingRows(entries,level,byDepartment){
  const buckets=new Map();
  for(const {course,person} of entries){
    if(course.status!=="설강")continue;
    const confirmed=person&&!person.label.includes("미확인")&&!course.note;
    if(!byDepartment&&!confirmed)continue;
    if(level==="ug"&&course.degree!=="학사")continue;
    if(level==="grad"&&(!course.degree||course.degree==="학사"))continue;
    const unit=course.unit;
    const key=byDepartment?unit.id:person.key;
    if(!buckets.has(key))buckets.set(key,{
      person:byDepartment?null:person,unit:byDepartment?unit:null,
      sections:new Set(),subjects:new Set(),units:new Map(),intervals:new Map(),timed:0
    });
    const row=buckets.get(key);
    const section=JSON.stringify([course.code,course.section]);
    if(row.sections.has(section))continue;
    row.sections.add(section);
    row.subjects.add(course.code);
    row.units.set(unit.id,unit);
    if(!course.meetings.length)continue;
    row.timed++;
    // Different instructors may lecture concurrently. An unknown section has no shared identity.
    const owner=confirmed?person.key:section;
    if(!row.intervals.has(owner))row.intervals.set(owner,[]);
    row.intervals.get(owner).push(...course.meetings);
  }
  return Array.from(buckets.values(),row=>({
    person:row.person,unit:row.unit,units:row.units.size,unitNames:[...row.units.values()].map(deptLabel).join(", "),
    sections:row.sections.size,subjects:row.subjects.size,timed:row.timed,
    hours:[...row.intervals.values()].reduce((sum,slots)=>sum+weeklyMinutes(slots),0)
  }));
}
