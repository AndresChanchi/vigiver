export function verifyIdentity():Promise<{tokenId:string;owner:string;block:string;observedAt:string;cardSha256:string;proposalSignatureVerified:false;executionAuthorized:false}>;
export function verifyPublicCard():Promise<boolean>;
export function verifyEndorsement(bundle:unknown,foundryRaw:string|undefined,loadSaved:(id:any)=>Promise<string>):Promise<{attribution:string;reviewSha256:string;proposalSignatureVerified:boolean;executionAuthorized:false;modelAuthorshipVerified:false}>;
