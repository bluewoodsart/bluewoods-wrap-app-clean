import { test } from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const css=readFileSync(new URL('../src/styles/bwb-theme.css',import.meta.url),'utf8');
const color=(key)=>css.match(new RegExp('--bwb-'+key+': *#([0-9A-Fa-f]{6})'))?.[1];
const lum=(hex)=>hex.match(/../g).map(x=>parseInt(x,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
test('Midnight surfaces keep readable text, accents and the primary button',()=>{
 for(const surface of ['background','card','elevated']){
   for(const fg of ['text','secondary','cyan','victory','gold']){
      const [a,b]=[lum(color(fg)),lum(color(surface))].sort((x,y)=>y-x);
      assert.ok((a+.05)/(b+.05)>=4.5,fg+' on '+surface);
   }
 }
});
test('Classic and nonparticipating workspaces are outside the theme selectors',()=>{
 assert.match(css,/\[data-bwb-theme="midnight"\]/);
 for (const selector of css.split('}').slice(1).filter(s=>s.includes('{'))) assert.match(selector,/\[data-bwb-theme="midnight"\]/);
});
