// A conceptual expectation model of freely moving particles in two equal volumes.
// This is not a calibrated diffusion coefficient, membrane, or molecular dynamics model.
export function diffusionStep(left,right,exchange){
 if(![left,right,exchange].every(Number.isFinite)||left<0||right<0||exchange<0||exchange>0.5)throw Error('Invalid diffusion model setting');
 const leftToRight=left*exchange,rightToLeft=right*exchange,net=leftToRight-rightToLeft;
 return {left:left-net,right:right+net,leftToRight,rightToLeft,net};
}
export function diffusionTrial(initialLeft,exchange,steps){
 if(![10,20,30,40,50,60,70,80,90].includes(initialLeft)||![0.05,0.1,0.2,0.25].includes(exchange)||!Number.isInteger(steps)||steps<1||steps>12)throw Error('Unsupported diffusion setting');
 let left=initialLeft,right=100-initialLeft,result;
 const history=[{step:0,left,right}];
 for(let step=1;step<=steps;step++){result=diffusionStep(left,right,exchange);left=result.left;right=result.right;history.push({step,left,right,...result});}
 return {initialLeft,exchange,steps,left,right,lastFlux:result.net,leftToRight:result.leftToRight,rightToLeft:result.rightToLeft,history};
}
const fmt=x=>Math.abs(x)<0.0005?'0':Number(x.toFixed(3)).toString();
export function diffusionWorksheet(trials){return trials.length?['GENERATED MODEL VALUES, NOT PHYSICAL MEASUREMENTS','Equal volumes, expected particle totals; symmetric exchange per step. Start left | exchange fraction | steps | expected left | expected right | signed net last step (positive = left to right; negative = right to left)',...trials.map(t=>[t.initialLeft,t.exchange,t.steps,fmt(t.left),fmt(t.right),fmt(t.lastFlux)].join(' | '))].join('\n'):'';}
export const diffusionNumber=fmt;

// Positive signed flux is left to right; negative is right to left.
export function diffusionDirection(initialLeft){
 if(![10,20,30,40,50,60,70,80,90].includes(initialLeft))throw Error('Unsupported diffusion setting');
 return initialLeft===50?'no-net':initialLeft>50?'toward-right':'toward-left';
}

// Visual rounding only; the exact model values remain available separately.
export function diffusionDotCounts(frame){
 const left=Math.round(frame.left);
 return {left,right:100-left};
}
