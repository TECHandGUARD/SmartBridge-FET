// Practice activity is not equivalent to curriculum mastery or a school mark.
export function validPracticeScore(row) {
  const raw=row?.percentage;
  if(typeof raw !== 'number' && (typeof raw !== 'string' || !raw.trim() || !/^\d+(?:\.\d+)?$/.test(raw.trim()))) return null;
  const value=Number(raw);
  return Number.isFinite(value)&&value>=0&&value<=100 ? value : null;
}
export function summarisePracticeResults(rows) {
  const valid=(Array.isArray(rows)?rows:[]).flatMap(row=>{
    const score=validPracticeScore(row);
    return score===null?[]:[{...row,practiceScore:score}];
  });
  const mean=items=>items.length?Math.round(items.reduce((sum,row)=>sum+row.practiceScore,0)/items.length):null;
  const groups=new Map();
  for (const row of valid) {if(!row.subject)continue;const items=groups.get(row.subject)||[];items.push(row);groups.set(row.subject,items);}
  return {valid,average:mean(valid),attemptCount:valid.length,subjects:[...groups].map(([subject,items])=>({subject,average:mean(items),attemptCount:items.length}))};
}
