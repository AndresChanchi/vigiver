// SPDX-License-Identifier: MIT OR Apache-2.0
import type { AuthorizationEnvelope } from '../../../../core/authorization/authorization-v1.ts';
export const ZERO='0x'+'0'.repeat(40), ZERO_HASH='0x'+'0'.repeat(64);
export function requireThat(condition:unknown, code:string):asserts condition {if(!condition)throw new Error(code);}
export function address(v:unknown):string {requireThat(typeof v==='string'&&/^0x[0-9a-fA-F]{40}$/.test(v),'invalid-address');return v.toLowerCase();}
export function hex(v:unknown,bytes?:number):string {requireThat(typeof v==='string'&&/^0x(?:[0-9a-fA-F]{2})*$/.test(v)&&(bytes===undefined||v.length===2+bytes*2),'invalid-bytes');return v.toLowerCase();}
export function uint(v:unknown):bigint {requireThat(typeof v==='string'&&/^0x(?:0|[1-9a-f][0-9a-f]*)$/.test(v)&&v.length<=66,'invalid-quantity');return BigInt(v);}
export function word(n:bigint):string {requireThat(typeof n==='bigint'&&n>=0n&&n<2n**256n,'invalid-uint');return n.toString(16).padStart(64,'0');}
export function quantity(n:bigint):string {word(n);return '0x'+n.toString(16);}
export function aw(v:string):string {return address(v).slice(2).padStart(64,'0');}
export function hw(v:string):string {return hex(v,32).slice(2);}
export function wordAddress(w:string):string {requireThat(/^0{24}[0-9a-f]{40}$/.test(w),'invalid-address-word');return '0x'+w.slice(24);}
export function words(v:unknown,n:number):string[] {return hex(v,n*32).slice(2).match(/.{64}/g)??[];}
export function bytes(v:string):Uint8Array {return Uint8Array.from(hex(v).slice(2).match(/../g)??[],s=>parseInt(s,16));}
export function toHex(v:Uint8Array):string {return '0x'+Array.from(v,x=>x.toString(16).padStart(2,'0')).join('');}
export async function sha(v:Uint8Array):Promise<string> {return toHex(new Uint8Array(await crypto.subtle.digest('SHA-256',Uint8Array.from(v))));}
export async function hashJson(v:unknown):Promise<string> {return sha(new TextEncoder().encode(JSON.stringify(v)));}
export type Workspace={target:string;owner:string;parameter:string;keyHash:string;epoch:string;nonce:string;protectedMode:boolean};
export function decodeWorkspace(raw:unknown,user:string,hub:string,target:string):Workspace {
 const [t,o,p,k,e,n,mode]=words(raw,7);const owner=wordAddress(o);const protectedMode=BigInt('0x'+mode)===1n;requireThat(mode===word(protectedMode?1n:0n)&&wordAddress(t)===target&&target!==ZERO,'invalid-workspace');
 const keyHash='0x'+k;requireThat(owner===(protectedMode?hub:user)&&(protectedMode?keyHash!==ZERO_HASH:keyHash===ZERO_HASH),'invalid-workspace');
 return {target,owner,parameter:BigInt('0x'+p).toString(),keyHash,epoch:BigInt('0x'+e).toString(),nonce:BigInt('0x'+n).toString(),protectedMode};
}
// Solidity immutable slots are grouped by AST id; match every group, not an assumed id.
export function verifyTargetRuntime(raw:unknown,template:string,refs:Record<string,{start:number;length:number}[]>,user:string,hub:string):void {
 const actual=bytes(hex(raw)),base=bytes(template);requireThat(actual.length===base.length&&Object.keys(refs).length===2,'target-code');const allowed=new Set([aw(user),aw(hub)]),seen=new Set<number>();
 for(const group of Object.values(refs)){requireThat(group.length>0,'target-code');let value:string|undefined;for(const {start,length} of group){requireThat(Number.isSafeInteger(start)&&start>=0&&length===32&&start+length<=actual.length,'target-code');for(let i=start;i<start+length;i++){requireThat(!seen.has(i),'target-code');seen.add(i);}const slot=toHex(actual.slice(start,start+length)).slice(2);requireThat(value===undefined||value===slot,'target-code');value=slot;actual.set(base.slice(start,start+length),start);}requireThat(value!==undefined&&allowed.delete(value),'target-code');}
 requireThat(allowed.size===0&&actual.every((x,i)=>x===base[i]),'target-code');
}
const ALPHABET='qpzry9x8gf2tvdw0s3jn54khce6mua7l';
export function nativeAddress(evm:string):string {const data=bytes(address(evm));let acc=0,bits=0;const digits:number[]=[];for(const b of data){acc=(acc<<8)|b;bits+=8;while(bits>=5){bits-=5;digits.push((acc>>>bits)&31);}}requireThat(bits===0,'invalid-address');const prefix='qor';let chk=1;for(const v of [...Array.from(prefix,c=>c.charCodeAt(0)>>5),0,...Array.from(prefix,c=>c.charCodeAt(0)&31),...digits,0,0,0,0,0,0]){const top=chk>>>25;chk=((chk&0x1ffffff)<<5)^v;[0x3b6a57b2,0x26508e6d,0x1ea119fa,0x3d4233dd,0x2a1462b3].forEach((g,i)=>{if((top>>>i)&1)chk^=g;});}chk^=1;return prefix+'1'+[...digits,...Array.from({length:6},(_,i)=>(chk>>>(5*(5-i)))&31)].map(x=>ALPHABET[x]).join('');}
export function executeData(selector:string,e:AuthorizationEnvelope,sig:Uint8Array):string {
 requireThat(sig.length===4627,'invalid-signature');const signature=toHex(sig).slice(2);const head=[word(e.chainId),aw(e.controller),aw(e.authority),aw(e.executor),aw(e.target),word(e.action),word(e.argument),word(e.value),hw(e.expectedState),hw(e.keyHash),word(e.policyEpoch),word(e.nonce),word(e.validAfter),word(e.validBefore),hw(e.evidenceHash),word(512n)].join('');return hex(selector,4)+head+word(BigInt(sig.length))+signature.padEnd(Math.ceil(signature.length/64)*64,'0');
}
export function base64Signature(raw:unknown):Uint8Array {requireThat(typeof raw==='string'&&raw.length<=6200&&/^[A-Za-z0-9+/]+={0,2}$/.test(raw),'invalid-signature');const decoded=Uint8Array.from(atob(raw),c=>c.charCodeAt(0));requireThat(decoded.length===4627,'invalid-signature');return decoded;}

export function receiptLogMatches(raw:unknown,emitter:string,topics:readonly string[],data:string):boolean {
 if(typeof raw!== 'object'||raw===null||!('address' in raw)||!('topics' in raw)||!('data' in raw))return false;
 return typeof raw.address==='string'&&raw.address.toLowerCase()===emitter&&Array.isArray(raw.topics)&&raw.topics.length===topics.length&&raw.topics.every((v:unknown,i:number)=>typeof v==='string'&&v.toLowerCase()===topics[i])&&typeof raw.data==='string'&&raw.data.toLowerCase()===data;
}
