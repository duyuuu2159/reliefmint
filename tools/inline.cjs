#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const scripts=[];
const html=read('index.html')
  .replace(/<script defer src="(src\/\w+\.js)"><\/script>/g,(_,file)=>{
    scripts.push('<script>\n'+read(file).replace(/<\/script/gi,'<\\/script')+'\n</script>');return '';
  })
  .replace('<link rel="stylesheet" href="src/studio.css">',()=>'<style>\n'+read('src/studio.css')+'\n</style>')
  .replace('</body>',()=>scripts.join('\n')+'\n<!--\n'+read('LICENSE').replaceAll('--','—')+'\n-->\n</body>');
if(scripts.length!==5 || html.includes('="src/'))throw Error('Missing local resources');
const filename=process.argv[2]||'dist/reliefmint.html';
if(path.extname(filename).toLowerCase()!=='.html')throw Error('Expected a new .html filename');
fs.mkdirSync(path.dirname(path.resolve(filename)),{recursive:true});
fs.writeFileSync(filename,html,{flag:'wx'});
console.log('Created',filename);
