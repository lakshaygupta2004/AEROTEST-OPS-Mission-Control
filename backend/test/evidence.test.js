import test from "node:test";
import assert from "node:assert/strict";
import {settings,evidenceRow} from "../evidence.js";
import handler from "../api/control.js";
import {own} from "../policy.js";

test("MySQL requires complete settings and certificate verification",()=>{
  const env={MYSQL_HOST:"example.invalid",MYSQL_DATABASE:"qa",MYSQL_USER:"qa",MYSQL_PASSWORD:"test-only"};
  for(const k in env)assert.equal(settings({...env,[k]:""}),null);
  assert.equal(settings({...env,MYSQL_PORT:"65536"}),null);
  const config=settings(env);
  assert.equal(config.port,3306);
  assert.equal(config.ssl.rejectUnauthorized,true);
  assert.equal(config.ssl.verifyIdentity,true);
  assert.equal(config.flags,"-LOCAL_FILES");
  assert.throws(()=>evidenceRow("run","dataset","Passed","frame-1.png",Buffer.alloc(0)));
});

test("public homepage access never grants evidence writes",async()=>{
  const req={method:"POST",headers:{origin:own,"content-type":"application/json"},
    body:{action:"execute",approved:true,mysql:true,url:own+"/",cases:[
      {id:"PUBLIC",selected:true,priority:"P0",severity:"S1",check:"load",expected:""}]}};
  const res={setHeader(){},end(data){this.data=data}};
  await handler(req,res);
  assert.equal(res.statusCode,403);
});

test("Vercel rejects local database targets without exposing configuration",async()=>{
  const {diagnose}=await import("../evidence.js");
  for(const host of ["localhost","127.0.0.1","::1"])
    assert.match(await diagnose({VERCEL:"1",MYSQL_HOST:host}),/^Local address/);
  assert.match(await diagnose({MYSQL_HOST:"mysql://example.invalid"}),/^Use the database hostname/);
});
