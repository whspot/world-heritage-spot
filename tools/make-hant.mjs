// Builds Traditional Chinese (zh-Hant) site names from the official Simplified Chinese list.
// Needs opencc-js: npm install --no-save opencc-js@1.4.2
import fs from 'fs';import {createRequire} from 'module';
const require=createRequire(process.cwd()+'/x.js');const O=require('opencc-js');
const chars=O.Converter({from:'cn',to:'tw'}),phrases=O.Converter({from:'cn',to:'twp'});
const fix=t=>t.replace(/賬/g,'帳');
const zh=JSON.parse(fs.readFileSync('data/names/zh.json','utf8')),out={};
for(const id in zh){const[n,d]=zh[id];out[id]=d?[fix(chars(n)),fix(phrases(d))]:[fix(chars(n))]}
fs.writeFileSync('data/names/zh-Hant.json',JSON.stringify(out));
console.log('zh-Hant names',Object.keys(out).length);
