// Local planning only: hypothetical estimates, not account balances or platform charges.
const between=(value,min,max)=>Number.isFinite(value)&&value>=min&&value<=max;
const number=value=>typeof value==='number'?value:typeof value==='string'&&value.trim()!==''?Number(value):NaN;
export const BUSINESS_DEFAULTS=Object.freeze({hourlyRate:'',scheduledHours:'',fillPercent:'',preparationMinutes:'',monthlyCosts:'',sessionCost:'',deductionPercent:''});
export function estimateTutorBusiness(input){
 const hourlyRate=number(input?.hourlyRate), scheduledHours=number(input?.scheduledHours), fillPercent=number(input?.fillPercent), preparationMinutes=number(input?.preparationMinutes), monthlyCosts=number(input?.monthlyCosts), sessionCost=number(input?.sessionCost), deductionPercent=number(input?.deductionPercent);
 if(!between(hourlyRate,0,10000)||!between(scheduledHours,0,744)||!between(fillPercent,0,100)||!between(preparationMinutes,0,180)||!between(monthlyCosts,0,1000000)||!between(sessionCost,0,10000)||!between(deductionPercent,0,100))return null;
 // Model one-hour sessions for clarity. A booked hour is not necessarily paid.
 const paidHours=scheduledHours*fillPercent/100;
 const gross=hourlyRate*paidHours;
 const variable=paidHours*(hourlyRate*deductionPercent/100+sessionCost);
 const contribution=gross-variable-monthlyCosts;
 const totalTime=paidHours*(1+preparationMinutes/60);
 const marginPerHour=hourlyRate*(1-deductionPercent/100)-sessionCost;
 const round=v=>Math.round((v+Number.EPSILON)*100)/100;
 return {paidHours:round(paidHours),gross:round(gross),variable:round(variable),fixed:round(monthlyCosts),contribution:round(contribution),totalTime:round(totalTime),effectiveHourly:totalTime>0?round(contribution/totalTime):null,breakEvenHours:marginPerHour>0?Math.ceil(monthlyCosts/marginPerHour):null};
}
