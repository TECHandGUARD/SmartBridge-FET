export function nscAchievement(mark){
 if(typeof mark!=='number'||!Number.isFinite(mark)||mark<0||mark>100)return null;
 return mark>=80?7:mark>=70?6:mark>=60?5:mark>=50?4:mark>=40?3:mark>=30?2:1;
}
export function sixSubjectPlan(marks){
 if(!Array.isArray(marks)||marks.length!==6||marks.some(m=>nscAchievement(m)===null))return null;
 const total=marks.reduce((sum,m)=>sum+m,0);
 return {points:marks.reduce((sum,m)=>sum+nscAchievement(m),0),percentageTotal:total,average:total/6};
}
const ALIASES=[
 ['uct','university of cape town'],
 ['wits','university of the witwatersrand','university of witwatersrand'],
 ['up','university of pretoria'],
 ['su','stellenbosch university','university of stellenbosch'],
 ['uj','university of johannesburg'],
 ['ukzn','university of kwazulu natal','university of kwazulunatal'],
 ['nmu','nelson mandela university'],
 ['uwc','university of the western cape','university of western cape'],
 ['rhodes','rhodes university'],
 ['unisa','university of south africa'],
 ['cput','cape peninsula university of technology'],
 ['tut','tshwane university of technology'],
 ['ufh','university of fort hare'],
 ['wsu','walter sisulu university'],
 ['cut','central university of technology'],
 ['ufs','university of the free state','university of free state'],
 ['nwu','north west university'],
 ['dut','durban university of technology']
];
export function universityIdentity(value){
 const normalized=String(value||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 if(!normalized)return '';
 // Exclude a trailing matching acronym in parentheses: compare exact registered names/aliases only.
 for(const [acronym,...names] of ALIASES){
  if(normalized===acronym||names.includes(normalized)||names.some(name=>normalized===name+' '+acronym))return acronym;
 }
 return normalized;
}
export function sameUniversity(a,b){
 const left=universityIdentity(a),right=universityIdentity(b);return Boolean(left&&right&&left===right);
}
export function safeHttps(value){
 try{const url=new URL(value);if(url.protocol==='https:'&&!url.username&&!url.password)return url.href;}catch{}
 return null;
}
