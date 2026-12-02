// Node-only import boundary. Never serve local inputs through the browser.
import {stat,readFile} from 'node:fs/promises';import path from 'node:path';
export async function readText(file){if((await stat(file)).size>25*1024*1024)throw Error('Input above 25 MiB: '+path.basename(file));return new TextDecoder('utf-8',{fatal:true}).decode(await readFile(file))}
export async function loadCase(file){const c=JSON.parse(await readText(file));if(!c||typeof c!=='object'||Array.isArray(c))throw Error('Invalid case object');
for(const k of ['baseline','candidate','observations']){const key=k+'File';if(!Object.hasOwn(c,key))continue;if(Object.hasOwn(c,k)||typeof c[key]!=='string')throw Error('Use exactly one input for '+k);c[k]=JSON.parse(await readText(path.resolve(path.dirname(file),c[key])));delete c[key]}
return c}
