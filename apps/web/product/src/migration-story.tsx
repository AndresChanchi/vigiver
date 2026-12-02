// SPDX-License-Identifier: MIT OR Apache-2.0
import {useEffect,useState} from 'react';
import type {T} from './i18n.ts';
import {sha} from './sandbox-wire.ts';

export function useMotion(){
 const [reduced,setReduced]=useState(()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches);
 useEffect(()=>{const q=window.matchMedia('(prefers-reduced-motion: reduce)');const change=()=>setReduced(q.matches);q.addEventListener('change',change);return()=>q.removeEventListener('change',change);},[]);
 return reduced;
}
// Orthographic projection of a genuinely three-dimensional toy lattice.
function Crystal({moving}:{moving:boolean}){
 const [angle,setAngle]=useState(.65);
 useEffect(()=>{if(!moving)return;let frame=0,last=0;const tick=(now:number)=>{if(now-last>=40){setAngle(.65+now/4200);last=now;}frame=requestAnimationFrame(tick);};frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame);},[moving]);
 function project(i:number,j:number,k:number){const x=i*24+j*8,z=k*24+j*4,y=j*24;const a=x*Math.cos(angle)-z*Math.sin(angle),b=x*Math.sin(angle)+z*Math.cos(angle);return [290+a,154+y*.83+b*.55,b] as const;}
 const n=[-2,-1,0,1,2];const points=n.flatMap(i=>n.flatMap(j=>n.map(k=>({i,j,k,p:project(i,j,k)}))));
 return <g>{points.flatMap(({i,j,k,p})=>[[i+1,j,k],[i,j+1,k],[i,j,k+1]].filter(q=>q.every(v=>v<=2)).map(([a,b,c])=>{const q=project(a,b,c);return <line key={`${i},${j},${k}/${a},${b},${c}`} x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} stroke="#82a5c1" strokeWidth=".8" opacity=".35"/>;}))}{points.sort((a,b)=>a.p[2]-b.p[2]).map(({i,j,k,p})=><circle key={`${i},${j},${k}`} cx={p[0]} cy={p[1]} r={i===0&&j===0&&k===0?5:2.1} fill={i===0&&j===0&&k===0?'#79e0cd':'#aecbe6'} opacity={.55+(p[2]+100)/500}/>)}</g>;
}
const phases=['risk','migration','proof'] as const;
export function MigrationStory({t}:{t:T}){
 const reduced=useMotion(),[reading,setReading]=useState(false),[step,setStep]=useState(0);
 const moving=!reduced;
 useEffect(()=>{if(reading)return;const id=window.setInterval(()=>{if(!document.hidden)setStep(s=>(s+1)%3);},10000);return()=>clearInterval(id);},[reading,step]);
 return <div className="migration-story" data-scene={phases[step]}>
 <svg className="story-svg" viewBox="0 0 580 312" role="img" aria-label={t('storyAlt')}>
 <defs><pattern id="story-grid" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M24 0H0V24" fill="none" stroke="#7c9fb5" strokeOpacity=".14"/></pattern><marker id="story-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L10 5L0 10Z" fill="#79e0cd"/></marker></defs>
 <rect width="580" height="312" fill="url(#story-grid)"/>
 {step===0?<g key="risk" className="scene">
 <circle cx="125" cy="140" r="57" className="story-outline"/><circle cx="125" cy="140" r="25" className="story-outline"/><path d="M148 140H213L227 126 242 140 255 127" className="story-key"/>
 <path d="M258 140H433" className="story-wire"/><path d="M258 140H433" className="story-signal risk-signal" style={{animationPlayState:moving?'running':'paused'}}/>
 <rect x="433" y="107" width="82" height="66" rx="3" className="story-outline"/><path d="M451 129H497M451 143H497M451 157H479" className="story-wire"/>
 <g className="threat-wave" style={{animationPlayState:moving?'running':'paused'}}><path d="M280 58Q299 20 318 58T356 58T394 58" fill="none" stroke="#ff9d7d" strokeWidth="3"/><path d="M337 65V108" stroke="#ff9d7d" strokeDasharray="4 4"/><circle cx="337" cy="140" r="20" fill="#182c3b" stroke="#ff9d7d"/><text x="337" y="147" textAnchor="middle" fill="#ff9d7d" fontSize="22">?</text></g>
 <text x="337" y="35" className="story-text warning-text">{t('quantumThreat')}</text><text x="125" y="225" className="story-text">ECDSA</text><text x="474" y="225" className="story-text">{t('target')}</text>
 </g>:step===1?<g key="migration" className="scene"><Crystal moving={moving}/><circle cx="72" cy="154" r="24" className="story-outline"/><path d="M61 154L72 143L83 154L72 165Z" className="story-key"/><path d="M103 154H172M411 154H488" className="story-arrow"/><path d="M103 154H172M411 154H488" className="story-signal" style={{animationPlayState:moving?'running':'paused'}}/><rect x="489" y="126" width="58" height="56" rx="2" className="story-outline"/><path d="M501 142H535M501 154H535M501 166H523" className="story-wire"/><text x="72" y="229" className="story-text">{t('user')}</text><text x="290" y="254" className="story-text accent-text">ML-DSA-87</text><text x="518" y="229" className="story-text">{t('target')}</text><text x="290" y="285" className="story-text secondary-text">L = Bℤ³</text></g>:<g key="proof" className="scene"><rect x="30" y="76" width="131" height="43" rx="3" className="story-outline"/><rect x="30" y="192" width="131" height="43" rx="3" className="story-outline"/><text x="95" y="102" className="story-text">{t('signedAction')}</text><text x="95" y="218" className="story-text">{t('changedAction')}</text><path d="M161 97H235M161 214H235" className="story-wire"/><path d="M161 97H235M161 214H235" className="story-signal" style={{animationPlayState:moving?'running':'paused'}}/><rect x="235" y="52" width="107" height="207" rx="4" className="story-gate"/><text x="288" y="145" className="story-text accent-text">{t('verify')}</text><text x="288" y="167" className="story-text secondary-text">pk, m, σ</text><path d="M342 97H464" className="story-arrow"/><path d="M342 214H401" stroke="#ff9d7d" strokeWidth="2" strokeDasharray="6 6"/><path d="M401 205L419 223M419 205L401 223" stroke="#ff9d7d" strokeWidth="3"/><rect x="464" y="70" width="86" height="54" rx="3" className="story-outline"/><text x="507" y="103" className="story-text accent-text">{t('accepted')}</text><text x="454" y="241" className="story-text warning-text">{t('rejected')}</text></g>}
 </svg>
 <div className="story-caption"><span className="scene-number">0{step+1} / 03</span><div><strong>{t(step===0?'riskTitle':step===1?'migrationTitle':'proofTitle')}</strong><p>{t(step===0?'riskCopy':step===1?'migrationCopy':'proofCopy')}</p></div></div>
 <div className="scene-tabs" aria-label={t('scenes')}>{(['riskTab','migrationTab','proofTab'] as const).map((key,i)=><button key={key} aria-pressed={step===i} onClick={()=>setStep(i)}><span>0{i+1}</span>{t(key)}</button>)}<button className="reading-toggle" aria-pressed={reading} onClick={()=>setReading(v=>!v)}><span aria-hidden="true">{reading?'▶':'Ⅱ'}</span>{t(reading?'resumeReading':'pauseReading')}</button></div></div>;
}
// Real digests. A single-bit change is repeated automatically, never represented as a signature.
function bits(hex:string){return Array.from(hex.slice(2),v=>parseInt(v,16).toString(2).padStart(4,'0')).join('');}
export function Avalanche({t}:{t:T}){
 const reduced=useMotion(),[index,setIndex]=useState(0),[pairs,setPairs]=useState<{a:string;b:string;bit:number}|null>(null);
 useEffect(()=>{if(reduced)return;const id=setInterval(()=>{if(!document.hidden)setIndex(i=>(i+1)%56);},2300);return()=>clearInterval(id);},[reduced]);
 useEffect(()=>{let active=true;const raw=new TextEncoder().encode('vigiver'),other=Uint8Array.from(raw);other[Math.floor(index/8)]^=1<<(index%8);Promise.all([sha(raw),sha(other)]).then(([a,b])=>{if(active)setPairs({a:bits(a),b:bits(b),bit:index});}).catch(()=>{if(active)setPairs(null);});return()=>{active=false;};},[index]);
 const diff=pairs?Array.from(pairs.a).filter((v,i)=>v!==pairs.b[i]).length:0;
 return <section className="avalanche-strip" aria-label={t('hash')}><div><span className="tiny-label">FIG. 02 / SHA-256</span><h3>{t('hash')}</h3><p>{t('hashHelp')}</p></div><div className="hash-plot"><div className="hash-line"><code>m</code><div className="input-bits">{Array.from({length:56},(_,i)=><i key={i} className={pairs?.bit===i?'flip':((new TextEncoder().encode('vigiver')[Math.floor(i/8)]>>(i%8))&1)?'one':''}/>)}</div><code>1 bit</code></div><svg viewBox="0 0 400 66" role="img" aria-label={`${diff} ${t('bits')}`}>{pairs&&Array.from(pairs.a,(v,i)=><rect key={i} x={i%64*6.25} y={Math.floor(i/64)*15} width="5.25" height="12" fill={v!==pairs.b[i]?'#efbb83':v==='1'?'#aecbe6':'#385365'}/>)}</svg><div className="hash-counter"><strong>{pairs?diff:'—'}</strong><span>{t('bits')}</span></div></div></section>;
}
