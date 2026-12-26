// Local planning only: hypothetical estimates, not account balances or platform charges.
export const BUSINESS_LIMITS=Object.freeze({
 hourlyRate:[0,10000,.01],scheduledHours:[0,744,.5],workBudgetHours:[0,744,.5],fillPercent:[0,100,1],
 preparationMinutes:[0,180,1],monthlyCosts:[0,1000000,.01],sessionCost:[0,10000,.01],deductionPercent:[0,100,.1],
});
export const BUSINESS_DEFAULTS=Object.freeze(Object.fromEntries(Object.keys(BUSINESS_LIMITS).map(k=>[k,''])));
export function validBusinessField(key,value){
 const limits=BUSINESS_LIMITS[key];if(!limits)return false;
 const [min,max,step]=limits;
 if(typeof value==='string'&&!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value.trim()))return false;
 if(typeof value!=='string'&&typeof value!=='number')return false;
 const n=Number(value),scaled=n/step;
 return Number.isFinite(n)&&n>=min&&n<=max&&(n===0||Math.round(scaled)>0)&&Math.abs(scaled-Math.round(scaled))<1e-7;
}
export function estimateTutorBusiness(input){
 if(!Object.keys(BUSINESS_LIMITS).every(key=>validBusinessField(key,input?.[key])))return null;
 const {hourlyRate,scheduledHours,workBudgetHours,fillPercent,preparationMinutes,monthlyCosts,sessionCost,deductionPercent}=Object.fromEntries(Object.keys(BUSINESS_LIMITS).map(k=>[k,Number(input[k])]));
 // One-hour sessions, utilisation is a forecast, not a booked or paid session.
 const paidHours=scheduledHours*fillPercent/100;
 const prepHours=paidHours*preparationMinutes/60;
 const totalTime=paidHours+prepHours,fullyBookedTime=scheduledHours*(1+preparationMinutes/60);
 const calendarTime=scheduledHours+prepHours;
 const maxWholePaidSessions=Math.floor(Math.min(scheduledHours,workBudgetHours*60/(60+preparationMinutes)));
 const gross=hourlyRate*paidHours;
 const variable=paidHours*(hourlyRate*deductionPercent/100+sessionCost);
 const contribution=gross-variable-monthlyCosts;
 // Integer thousandths of a cent avoids floating-point drift at exact break-even boundaries.
 const marginScaled=Math.round(hourlyRate*100)*(1000-Math.round(deductionPercent*10))-Math.round(sessionCost*100)*1000;
 const fixedScaled=Math.round(monthlyCosts*100)*1000;
 const breakEvenHours=fixedScaled===0?0:marginScaled>0?Math.ceil(fixedScaled/marginScaled):null;
 const breakEvenStatus=fixedScaled===0?(marginScaled>0?'no-fixed-costs':marginScaled===0?'no-surplus':'zero-only'):marginScaled<=0?'not-achievable':breakEvenHours>maxWholePaidSessions?'beyond-capacity':paidHours<breakEvenHours?'projected-shortfall':'projected-met';
 const warnings=[];
 if(totalTime>workBudgetHours+1e-8)warnings.push('Projected paid teaching and preparation exceed your work-time budget.');
 if(calendarTime>workBudgetHours+1e-8&&totalTime<=workBudgetHours+1e-8)warnings.push('Reserved teaching slots plus projected preparation exceed your work-time budget.');
 if(fullyBookedTime>workBudgetHours+1e-8)warnings.push('Full demand would exceed your work-time budget; reduce availability or preparation workload.');
 const round=v=>Math.round((v+Number.EPSILON)*100)/100;
 const result={paidHours:round(paidHours),gross:round(gross),variable:round(variable),fixed:round(monthlyCosts),contribution:round(contribution),totalTime:round(totalTime),prepHours:round(prepHours),calendarTime:round(calendarTime),fullyBookedTime:round(fullyBookedTime),maxWholePaidSessions,effectiveHourly:totalTime>0?round(contribution/totalTime):null,breakEvenHours,breakEvenStatus,warnings};
 return Object.values(result).every(v=>typeof v!=='number'||Number.isFinite(v))?result:null;
}
export const BREAK_EVEN_LABELS=Object.freeze({'no-fixed-costs':'No fixed costs to recover','no-surplus':'Zero margin; no surplus even with paid sessions','zero-only':'Only zero paid sessions avoid loss','not-achievable':'Not achievable under these assumptions','beyond-capacity':'Required hours exceed available work capacity','projected-shortfall':'Projected utilisation falls short','projected-met':'Projected utilisation reaches break-even'});
