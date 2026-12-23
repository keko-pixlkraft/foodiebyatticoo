import { readFileSync } from 'node:fs';

const {version}=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8'));
if(!/^\d+\.\d+\.\d+$/.test(version))throw new Error('Expected a numeric product version');
export const stamp=text=>text.replaceAll('__FOODIE_VERSION__',version);

const body=/<body[^>]*>([\s\S]*)<\/body>/;
export function salesShell(template){
  if(!body.test(template))throw Error('Missing presentation template');
  return template.replace(body,'<body data-sales-gate><p role="status">Opening presentation…</p></body>');
}
export function salesWorkspace(template){
  const match=body.exec(template);
  if(!match)throw Error('Missing presentation workspace');
  return stamp(match[1]);
}
