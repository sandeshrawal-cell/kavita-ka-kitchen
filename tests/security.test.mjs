import test from 'node:test';
import assert from 'node:assert/strict';
import {limited} from '../src/request-limit.js';
import {validateNewPassword} from '../src/auth-client.js';
test('new passwords reject short, repeated, email-only and predictable strings',()=>{
 for(const p of ['abc','00000000000000000','kavitakakitchen123','example@example.test']){
  assert.throws(()=>validateNewPassword(p,'example@example.test'));
 }
 validateNewPassword('several words with spaces 27');
 validateNewPassword('લીંબુ ભાત સૂરજ હળદર મોર');
});
test('limits separate clients, ignore user supplied forwarded headers and reset after the window',()=>{
 const headers={};
 const res={setHeader:(k,v)=>headers[k]=v,status(n){assert.equal(n,429);return this;},json(){}};
 const make=ip=>({headers:{'x-vercel-forwarded-for':ip,'x-forwarded-for':'198.51.100.42'}});
 const a=make('192.0.2.1');
 assert.equal(limited(a,res,1,1000),false);
 a.headers['x-forwarded-for']='198.51.100.43';
 assert.equal(limited(a,res,1,2000),true);
 assert.equal(headers['Retry-After'],'59');
 assert.equal(limited(make('192.0.2.2'),res,1,2000),false);
 assert.equal(limited(a,res,1,61000),false);
});
