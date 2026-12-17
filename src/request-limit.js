import {isIP} from 'node:net';
// Bound memory and retain counters for one minute per warm function instance.
const buckets=new Map();
export function limited(req,res,maximum,now=Date.now()){
 const address=req.headers?.['x-vercel-forwarded-for']?.split(',')[0].trim() || req.socket?.remoteAddress;
 if(!address||!isIP(address))return false;
 let b=buckets.get(address);
 if(!b||now>=b.until){
  if(buckets.size>=4096)buckets.delete(buckets.keys().next().value);
  b={until:now+60000,count:0};
  buckets.set(address,b);
 }
 if(++b.count<=maximum)return false;
 res.setHeader('Cache-Control','no-store');
 res.setHeader('Retry-After',String(Math.ceil((b.until-now)/1000)));
 res.status(429).json({error:'Too many requests. Please try again in a minute.'});
 return true;
}
