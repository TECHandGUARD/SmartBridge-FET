// NBT assesses AL, QL and MAT separately. Never reinterpret historical AQL or overall-band input.
// Reference: https://nbt.ac.za/sites/default/files/NBTPReport_2018.pdf#page=15
export const NBT_TESTS=['AQL','MAT'];
export const NBT_BANDS=['Basic','Intermediate','Intermediate Lower','Intermediate Upper','Proficient'];
export const NBT_METADATA_KEY='self_recorded_domain_results_v1';
export function nbtAvailableTests(value){return NBT_TESTS.filter(t=>Array.isArray(value)?value.includes(t):true);}
export function nbtOfficialLink(value){try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password&&['nbt.ac.za','www.nbt.ac.za','nbtests.uct.ac.za'].includes(url.hostname)?url.href:null;}catch{return null;}}
export function nbtScore(value){if(value===''||value==null)return null;if(!/^\d{1,3}(?:\.\d{1,2})?$/.test(String(value)))throw new Error('Enter a percentage from 0 to 100, with at most two decimals.');const n=Number(value);if(!Number.isFinite(n)||n>100||n<0)throw new Error('Enter a percentage from 0 to 100.');return n;}
export function nbtResults(row){
 const source=row?.metadata?.[NBT_METADATA_KEY]||{};
 const valid=value=>{try{return nbtScore(value);}catch{return null;}};
 return {al:valid(source.al?.score),ql:valid(source.ql?.score??row?.ql_score),mat:valid(source.mat?.score??row?.mat_score),alBand:NBT_BANDS.includes(source.al?.band)?source.al.band:'',qlBand:NBT_BANDS.includes(source.ql?.band)?source.ql.band:'',matBand:NBT_BANDS.includes(source.mat?.band)?source.mat.band:''};
}
export function nbtResultPatch(row,form){
 const available=nbtAvailableTests(row?.tests_registered);
 const domains=available.includes('AQL')?['al','ql']:[];if(available.includes('MAT'))domains.push('mat');
 const scores={};for(const domain of domains){const score=nbtScore(form[domain]);const band=form[domain+'Band']||null;if(band&&!NBT_BANDS.includes(band))throw new Error('Choose the band printed on the official report.');scores[domain]={score,band};}
 if(!Object.values(scores).some(d=>d.score!==null||d.band!==null))throw new Error('Enter at least one result from your report.');
 // Only store separately-labelled domains; retain legacy combined AQL and overall band exactly as entered.
 return {metadata:{...(row?.metadata||{}),[NBT_METADATA_KEY]:scores},...(domains.includes('ql')?{ql_score:scores.ql.score}:{}),...(domains.includes('mat')?{mat_score:scores.mat.score}:{}),status:'completed'};
}
