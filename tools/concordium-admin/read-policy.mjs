// SPDX-License-Identifier: MIT OR Apache-2.0
// Read-only RPC policy; do not use for signing or submitting transactions.
import {performance} from 'node:perf_hooks';
import {setTimeout as sleep} from 'node:timers/promises';
export function readPolicy({clock=()=>performance.now(), pause=sleep,
    random=Math.random, budgetMs=120000, rpcMs=15000,
    log=(event)=>console.error(JSON.stringify(event))}={}) {
    const start=clock();
    return async function read(method, operation) {
        for (let attempt=1; attempt<=3; attempt++) {
            if (clock()-start+rpcMs>budgetMs) throw new Error('RPC read budget exhausted');
            const began=clock();
            try {
                const value=await operation();
                if (clock()-start>budgetMs) throw new Error('RPC read budget exhausted');
                log({event:'rpc-read',method,attempt,elapsedMs:Math.round(clock()-began),result:'success'});
                return value;
            } catch(error) {
                const code=error?.code;
                const transient=['UNAVAILABLE','DEADLINE_EXCEEDED',14,4].includes(code);
                const delay=Math.floor(250*2**(attempt-1)*(1+random()));
                const retry=transient && attempt<3 && clock()-start+delay+rpcMs<=budgetMs;
                log({event:'rpc-read',method,attempt,elapsedMs:Math.round(clock()-began),result:'failure',code:code??'LOCAL',retry});
                if (!retry) throw error;
                await pause(delay);
            }
        }
    };
}
