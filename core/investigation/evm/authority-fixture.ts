// SPDX-License-Identifier: MIT OR Apache-2.0
// Synthetic, deterministic test data only; not evidence of any public deployment.
import {observeContract} from "./contract-observation.ts";
import type {EvmStorageReadPort} from "./http-evm-reader.ts";
import {PROXY_SLOTS} from "./proxy-observation.ts";
export const TARGET="0x"+"11".repeat(20), OWNER="0x"+"22".repeat(20), ADMIN="0x"+"33".repeat(20), IMPL="0x"+"44".repeat(20);
export const BLOCK={number:"0x20",hash:"0x"+"ab".repeat(32),timestamp:"0x100"};
export const ZERO="0x"+"00".repeat(32);
export const word=(a:string)=>"0x"+"0".repeat(24)+a.slice(2);
export function fixture(options:{owner?:string|null;proxy?:boolean;codes?:Record<string,string>}={}){
    const calls:{method:string;address?:string;block?:string}[]=[];
    const codes:Record<string,string>={[TARGET]:"0x6000",[OWNER]:"0x",[ADMIN]:"0x6001",[IMPL]:"0x6002",...options.codes};
    const reader:EvmStorageReadPort={
        async chainId(){calls.push({method:"chain"});return "0x66eee";},
        async block(block){calls.push({method:"block",block});return BLOCK;},
        async code(address,block){calls.push({method:"code",address,block});return codes[address]??"0x";},
        async storage(address,slot,block){calls.push({method:"storage",address,block});return options.proxy&&address===TARGET?slot===PROXY_SLOTS[0][1]?word(IMPL):slot===PROXY_SLOTS[1][1]?word(ADMIN):ZERO:ZERO;},
        async call(tx,block){calls.push({method:"call",address:tx.to,block});if(tx.to===TARGET&&tx.data==="0x8da5cb5b"&&options.owner!==null)return word(options.owner??OWNER);throw Error("Fixture unavailable");},
    };
    return {reader,calls,target:()=>observeContract(reader,{chainId:421614n,address:TARGET,sourceId:"fixture",block:32n})};
}
