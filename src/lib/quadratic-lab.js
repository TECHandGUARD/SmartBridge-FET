// Original Grade 10 exploration of y = ax² + q. Fixed plot domain [-3,3].
export function quadraticTrial(a,q){
 if(![-2,-1,-.5,.5,1,2].includes(a)||!Number.isInteger(q)||q< -4||q>4)throw Error('Unsupported quadratic setting');
 const y=x=>a*x*x+q;
 const roots=-q/a;
 return {a,q,turningPoint:[0,q],opening:a>0?'up':'down',roots:roots<0?[]:roots===0?[0]:[-Math.sqrt(roots),Math.sqrt(roots)],points:Array.from({length:7},(_,i)=>({x:i-3,y:y(i-3)})),curve:Array.from({length:121},(_,i)=>{const x=(i-60)/20;return {x,y:y(x)};})};
}
export const labNumber=n=>String(Number(n.toFixed(3)));
// First-use controls change only the vertical translation, preserving shape.
export function shiftQuadratic(a,q,delta){
 if(![-1,1].includes(delta))throw Error('Use one-unit translation steps');
 quadraticTrial(a,q);
 return quadraticTrial(a,Math.max(-4,Math.min(4,q+delta)));
}
export function quadraticWorksheet(trials){
 return trials.length?['ORIGINAL QUADRATIC MODEL VALUES','a | q | turning point | x-intercepts (rounded where necessary)',...trials.map(t=>[t.a,t.q,'(0, '+t.q+')',t.roots.length?t.roots.map(labNumber).join(', '):'none'].join(' | '))].join('\n'):'';
}
