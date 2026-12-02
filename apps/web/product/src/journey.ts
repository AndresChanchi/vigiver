// SPDX-License-Identifier: MIT OR Apache-2.0
import type {Key} from './i18n.ts';
export type Stage=0|1|2|3;
export function stageOf(own:boolean,workspace:{protectedMode:boolean}|null|undefined):Stage{return !own?0:!workspace?1:workspace.protectedMode?3:2;}
export function failureKey(code:string):Key{if(code==='wallet-coin118')return 'coinError';if(code==='wallet-account')return 'accountError';if(code==='wrong-chain')return 'networkError';if(code==='wallet-missing')return 'walletMissing';if(code==='wallet-cancelled')return 'cancelled';if(code==='receipt-pending')return 'receiptError';if(code==='state-changed'||code==='expired'||code==='anchor-changed')return 'stateError';if(code.startsWith('rpc-'))return 'rpcError';return 'error';}
export function walletPhase(phase:Key):boolean{return ['walletWait','walletCheck','signWork','sendWork'].includes(phase);}
