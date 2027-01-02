import {useMemo,useState} from 'react';
import {Button} from '@/components/ui/button';
import {quadraticTrial,labNumber,shiftQuadratic} from '@/lib/quadratic-lab';
export default function SmartBridgeQuadraticModel({trials,onTrialsChange}){
 const [a,setA]=useState(1),[q,setQ]=useState(0),[notice,setNotice]=useState('');
 const model=useMemo(()=>quadraticTrial(a,q),[a,q]);
 const x=v=>160+43*v,y=v=>116-v*4.4;
 const record=()=>{if(trials.some(t=>t.a===a&&t.q===q)){setNotice('This trial is already recorded.');return;}if(trials.length>=12){setNotice('Maximum twelve trials. Clear the saved trials first.');return;}onTrialsChange([...trials,model]);setNotice('Graph trial recorded.');};
 return <section className="rounded-2xl border bg-card p-4 sm:p-6 space-y-4" aria-label="Interactive quadratic graph">
  <div><p className="text-xs font-semibold uppercase text-primary">Mathematics studio · Grade 10</p><h4 className="text-xl font-bold">Explore the parabola</h4><p className="text-sm">Start with the graph. Move it up or down by one unit, then change its shape. No worksheet is needed to explore.</p></div>
  <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
   <div className="rounded-xl border bg-muted/30 p-2 sm:p-4"><p className="text-center text-2xl font-bold">y = {a===1?'':a===-1?'−':a}x² {q<0?'− '+Math.abs(q):q>0?'+ '+q:''}</p>
    <svg viewBox="0 0 320 232" className="w-full max-w-lg mx-auto block  rounded-xl" style={{color:'#e2e8f0'}} role="img" aria-label={'Graph opens '+model.opening+'; turning point (0, '+q+'); '+(model.roots.length?'x-intercepts '+model.roots.map(labNumber).join(', '):'no real x-intercepts')}>
     <rect width="320" height="232" rx="12" fill="#172e3d"/><rect x="31" y="15" width="258" height="202" rx="4" fill="#263f50"/>
     {[-3,-2,-1,0,1,2,3].map(n=><g key={n}><line x1={x(n)} x2={x(n)} y1={y(23)} y2={y(-23)} stroke="currentColor" opacity=".12"/><text x={x(n)} y="130" textAnchor="middle" fontSize="10" fill="currentColor">{n}</text></g>)}
     {[-20,-10,0,10,20].map(n=><g key={n}><line x1={x(-3)} x2={x(3)} y1={y(n)} y2={y(n)} stroke="currentColor" opacity=".12"/><text x="17" y={y(n)+3} fontSize="10" textAnchor="middle" fill="currentColor">{n}</text></g>)}
     <path d={'M'+x(-3)+' '+y(0)+' H'+x(3)+' M'+x(0)+' '+y(-23)+' V'+y(23)} stroke="currentColor" fill="none"/><text x="303" y="109" fontSize="12" fill="currentColor">x</text><text x="166" y="14" fontSize="12" fill="currentColor">y</text>
     <polyline fill="none" stroke="#7ce1d2" strokeWidth="3" strokeLinecap="round" points={model.curve.map(p=>x(p.x)+','+y(p.y)).join(' ')}/>
     <circle cx={x(0)} cy={y(q)} r="5" fill="#f4be67" stroke="white" strokeWidth="1.5"/>
     {model.roots.map(root=><circle key={root} cx={x(root)} cy={y(0)} r="3.5" fill="#46b3e0" stroke="white"/>)}
    </svg><p className="text-xs text-center">Plot window: −3 ≤ x ≤ 3. The curve continues beyond it.</p></div>
   <div className="space-y-4"><div className="rounded-xl border p-3 space-y-3"><h5 className="font-semibold">1. Move the graph</h5><p className="text-sm text-muted-foreground">Change its height without changing its shape.</p>
    <div className="grid grid-cols-2 gap-2"><Button type="button" variant="outline" className="min-h-11" disabled={q===-4} onClick={()=>{setQ(shiftQuadratic(a,q,-1).q);setNotice('');}}>↓ Down 1</Button><Button type="button" variant="outline" className="min-h-11" disabled={q===4} onClick={()=>{setQ(shiftQuadratic(a,q,1).q);setNotice('');}}>↑ Up 1</Button></div>
    <label className="block font-semibold text-sm">Vertical shift (q): {q}<input type="range" min={-4} max={4} step={1} value={q} className="block w-full h-11" onChange={e=>{setQ(Number(e.target.value));setNotice('');}}/></label></div>
    <label className="block font-semibold text-sm">2. Change shape and direction (a)<select value={a} onChange={e=>{setA(Number(e.target.value));setNotice('');}} className="block min-h-11 w-full border rounded-lg bg-background p-2 mt-1">{[-2,-1,-.5,.5,1,2].map(v=><option key={v} value={v}>{v}</option>)}</select></label>
    <div className="rounded-lg bg-muted p-3 space-y-2 text-sm" aria-live="polite" aria-atomic="true"><p className="font-semibold">3. Observe the result</p><p>{q===0?'No vertical shift from y = ax².':'The curve is shifted '+Math.abs(q)+' unit'+(Math.abs(q)===1?'':'s')+(q>0?' up.':' down.')} The shape depends on a, not q.</p><p>Opens <strong>{a>0?'upwards':'downwards'}</strong></p><p>Turning point: <strong>(0, {q})</strong></p><p>Axis of symmetry: <strong>x = 0</strong></p><p>Range: <strong>y {a>0?'≥':'≤'} {q}</strong></p><p>x-intercepts: <strong>{model.roots.length?model.roots.map(labNumber).join(', '):'None'}</strong></p></div>
    <Button variant="outline" onClick={()=>{setA(1);setQ(0);setNotice('Graph reset.');}}>Reset graph</Button></div>
  </div>
  <div className="rounded-xl border p-3 text-sm"><p className="font-semibold">Try this</p><p>Keep a = 1. Move q from 0 to −4. Where does the graph cross the x-axis now? Next, change a to −1 and compare the opening.</p></div>
  <details className="rounded-xl border p-3"><summary className="font-semibold cursor-pointer">Table of values</summary><table className="w-full text-center text-sm mt-2"><thead><tr><th scope="col">x</th><th scope="col">y</th></tr></thead><tbody>{model.points.map(p=><tr key={p.x} className="border-t"><th scope="row">{p.x}</th><td>{labNumber(p.y)}</td></tr>)}</tbody></table></details>
  <div className="flex gap-2 flex-wrap"><Button onClick={record}>Record trial ({trials.length}/12)</Button><Button variant="outline" disabled={!trials.length} onClick={()=>{onTrialsChange([]);setNotice('Trials cleared.');}}>Clear trials</Button></div><p role="status" className="text-sm">{notice}</p>
 </section>;
}
