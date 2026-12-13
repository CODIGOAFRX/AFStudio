// Procesar el índice publicado como texto. No ejecutar código de la descarga.
const fs=require('node:fs');
const s=fs.readFileSync('build/manual-index.js','utf8');
const pages=JSON.parse(s.slice(s.indexOf('= [')+2,s.lastIndexOf(';')).replace(/^\{u:/gm,'{"u":').replaceAll(',t:',',"t":').replaceAll(',k:',',"k":').replaceAll(',s:',',"s":'));
const scan=pages.map(p=>{
 const body=p.s.flat().join(' ');
 const matches=[...body.matchAll(/\b(?:(?:(?:Left-|Right-)?(?:Ctrl(?:\/Cmd)?|Shift|Alt(?:\/Opt)?|Cmd)\s*\+\s*)+(?:[a-z0-9]\b|F\d{1,2}|Ins(?:ert)?|Del(?:ete)?|Up|Down|Left|Right|Enter|Space|Home|Mouse.wheel|Click)|F(?:[1-9]|10|11|12))\b/ig)].map(m=>m[0].replace(/\/(Cmd|Opt)| /ig,''));
 const options=[...body.matchAll(/(?:^|\. |; |: )([A-Z][\w /'()+,&%-]{1,56}) (?:-|–) /g)].map(m=>m[1]);
 return {id:p.u,sections:p.s.length,chars:body.length,combos:[...new Set(matches)],options:[...new Set(options)],settings:/settings|preferences|configur/i.test(body)};
});
const rows=[...fs.readFileSync('build/keyboard.html','utf8').matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(m=>[...m[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(r=>r[1].replace(/<[^>]+>/g,'').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/\/(?:Cmd|Opt)\b/g,'').replace(/\s+/g,' ').trim())).filter(r=>r.length===2);
fs.writeFileSync('build/check.json',JSON.stringify({scan,rows},null,2));
console.log(pages.length,scan.reduce((n,r)=>n+r.sections,0),scan.filter(p=>p.combos.length).length,rows.length);
console.log(rows.map(([k,a],i)=>i+':'+(k.includes('Keys/')?a:k)).join(' '));
for(let p of scan.filter(p=>/envsettings_|songsettings/.test(p.id)))console.log(p.id,p.options.join(', '));
