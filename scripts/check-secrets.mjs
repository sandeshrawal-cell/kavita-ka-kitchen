import {execFileSync} from 'node:child_process';
import {readFileSync, lstatSync} from 'node:fs';
const paths=execFileSync('git',['ls-files','-z'],{encoding:'utf8',maxBuffer:16*1024*1024}).split('\0').filter(Boolean);
const patterns=[
 /(?:gh[pousr]_|github_pat_|sb_secret_|sk-(?:proj-)?)[A-Za-z0-9_-]{28,}/,
 /-----BEGIN (?:RSA |OPENSSH |EC |ENCRYPTED )?PRIVATE KEY-----/,
 /postgres(?:ql)?:\/\/[^\s:/]+:[^\s@/]{6,}@/,
 /AKIA[0-9A-Z]{16}/
];
function privilegedJWT(s){
 for(const token of s.matchAll(/eyJ[\w-]+\.(eyJ[\w-]+)\.[\w-]+/g)){
  try{if(JSON.parse(Buffer.from(token[1],'base64url')).role==='service_role')return true;}catch{}
 }
 return false;
}
let failed=false;
for(const file of paths){
 const sensitive=/(^|\/)(?:\.env(?:\..*)?|id_rsa|id_ed25519|.*\.(?:p12|pfx|key|dump|bak|sqlite))$/i.test(file)&&!file.endsWith('.env.example');
 if(!sensitive&&/\.(png|jpe?g|webp|woff2?|ttf|avif|gif)$/i.test(file))continue;
 const stat=lstatSync(file);
 if(!stat.isFile())throw Error('Unexpected non-regular file in tracked sources');
 const body=readFileSync(file,'utf8');
 if(sensitive||patterns.some(re=>re.test(body))||privilegedJWT(body)){
  console.error('Review possible sensitive data in',JSON.stringify(file));
  failed=true;
 }
}
if(failed) process.exitCode=1;
