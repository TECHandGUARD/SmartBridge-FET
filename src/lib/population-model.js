// Discrete, conceptual population expectations. Not an ecosystem forecast,
// empirical population model, or prescribed school practical.
export function populationTrial(initial,rate,capacity,steps){
 if(![10,20,40].includes(initial)||![0.1,0.2,0.3].includes(rate)||![80,120,200].includes(capacity)||!Number.isInteger(steps)||steps<1||steps>20)throw Error('Unsupported population model inputs');
 let unrestricted=initial,limited=initial;const history=[{step:0,unrestricted,limited}];
 for(let step=1;step<=steps;step++){
  unrestricted*=1+rate;
  limited+=rate*limited*(1-limited/capacity);
  history.push({step,unrestricted,limited});
 }
 return {initial,rate,capacity,steps,unrestricted,limited,history};
}
export const populationNumber=x=>Number(x.toFixed(2)).toString();
export function populationWorksheet(trials){return trials.length?['GENERATED POPULATION EXPECTATIONS, NOT FIELD MEASUREMENTS','Starting population | per-step rate | carrying capacity | steps | unrestricted expectation | limited expectation',...trials.map(t=>[t.initial,t.rate,t.capacity,t.steps,populationNumber(t.unrestricted),populationNumber(t.limited)].join(' | '))].join('\n'):'';}
