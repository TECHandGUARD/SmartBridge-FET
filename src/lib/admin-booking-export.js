// Spreadsheet-safe, bounded booking sample. Text is quoted and dangerous
// spreadsheet prefixes are visibly labelled as literal text, not formulas.
function textCell(value) {
  const raw=String(value??'');
  let text=raw.replace(/[\t\r\n]/g,' ');
  if (/^[\t\r\n]|^[\s\uFEFF]*[=+\-@]/u.test(raw.normalize('NFKC'))) text='Literal: '+text;
  return '"'+text.replaceAll('"','""')+'"';
}
function nonNegativeNumber(value,decimals){
  if(value===null||value===undefined||typeof value==='boolean'||(typeof value==='string'&&!value.trim()))return '';
  const n=Number(value);
  return Number.isFinite(n)&&n>=0?n.toFixed(decimals):'';
}
export function bookingSampleCSV(bookings){
  const rows=bookings.filter(b=>b.status==='confirmed'||b.status==='completed');
  const headers=['Student email','Tutor','Subject','Date','Time','Hours','Booked amount (ZAR)','Status'];
  return {count:rows.length,csv:[headers.map(textCell).join(','),...rows.map(b=>[
    textCell(b.student_email),textCell(b.tutor_name||b.tutor_email),textCell(b.subject),textCell(b.date),textCell(b.time),
    nonNegativeNumber(b.duration_hours,2),nonNegativeNumber(b.amount,2),textCell(b.status)
  ].join(','))].join('\r\n')};
}
