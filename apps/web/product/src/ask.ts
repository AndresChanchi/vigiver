// SPDX-License-Identifier: MIT OR Apache-2.0
export type Assistant='ChatGPT'|'Claude'|'Gemini';
const destinations:Record<Assistant,string>={ChatGPT:'https://chatgpt.com/',Claude:'https://claude.ai/new',Gemini:'https://gemini.google.com/app'};
export function assistantLink(name:Assistant,prompt:string):{url:string;prefilled:boolean}{
 const base=destinations[name];if(name==='Gemini')return {url:base,prefilled:false};
 const url=base+'?q='+encodeURIComponent(prompt);return url.length<=6500?{url,prefilled:true}:{url:base,prefilled:false};
}
export function waitTone(seconds:number):'normal'|'slow'|'long'{return seconds<15?'normal':seconds<45?'slow':'long';}
