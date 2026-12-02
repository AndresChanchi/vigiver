import {test,expect} from 'bun:test';
import {assistantLink,waitTone} from '../src/ask.ts';
test('assistant links encode exact question and use explicit fallback',()=>{const q='¿Qué significa? & #';for(const name of ['ChatGPT','Claude']){const r=assistantLink(name,q);expect(r.prefilled).toBe(true);expect(new URL(r.url).searchParams.get('q')).toBe(q);}expect(assistantLink('ChatGPT','x'.repeat(7000)).prefilled).toBe(false);expect(assistantLink('Gemini',q).prefilled).toBe(false);});
test('waiting colors are time bands, not success predictions',()=>{expect([0,14,15,44,45,100].map(waitTone)).toEqual(['normal','normal','slow','slow','long','long']);});
