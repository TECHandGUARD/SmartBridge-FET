// Private planning illustration only. No booking/checkout state or plan changes.
export function currentTutorProPrice(prices) {
 if(prices?.isPending||prices?.isLoading||prices?.isFetching)return {state:'checking',cents:null};
 if(prices?.isError||!Array.isArray(prices?.data))return {state:'unavailable',cents:null};
 const row=prices.data.find(r=>r.product==='tutor_pro');
 if(!row||!Number.isSafeInteger(row.amount_cents)||row.amount_cents<100||row.amount_cents>2147483647)return {state:'unavailable',cents:null};
 return {state:'ready',cents:row.amount_cents};
}
export function estimateTutorPlanComparison(rate,sessionCount,proCents){
 const amount=String(rate).trim(),count=String(sessionCount).trim();
 if(!/^\d+(?:\.\d{1,2})?$/.test(amount)||!/^\d+$/.test(count)||!Number.isSafeInteger(proCents)||proCents<100||proCents>2147483647)return null;
 const cents=Math.round(Number(amount)*100),n=Number(count);
 if(!Number.isSafeInteger(cents)||cents<0||cents>1000000||!Number.isSafeInteger(n)||n<0||n>744)return null;
 // The existing documented Standard fee is 10% + R20, capped at the actual booking price.
 const feePerSession=Math.min(cents,Math.round(cents/10)+2000);
 const standardCents=feePerSession*n;
 const difference=standardCents-proCents;
 return {feePerSession,standardCents,proCents,difference,outcome:difference<0?'standard-lower':difference>0?'conditional-pro-lower':'equal'};
}
