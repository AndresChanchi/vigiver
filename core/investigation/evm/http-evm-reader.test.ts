// SPDX-License-Identifier: MIT OR Apache-2.0
import { test } from "bun:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createHttpEvmReader, EvmReadError, type EvmReadErrorKind } from "./http-evm-reader.ts";
import { observeContract } from "./contract-observation.ts";

const URL = "https://rpc.example/";
const TARGET = "0x" + "ab".repeat(20);
const ZERO = "0x" + "0".repeat(40);
const OWNER = "0x" + "cd".repeat(20);
const WORD = "0x" + "0".repeat(24) + OWNER.slice(2);
const HEADER = { number: "0x20", hash: "0x" + "12".repeat(32), timestamp: "0x100" };
const TX = { to: TARGET, from: ZERO, data: "0x8da5cb5b", gas: "0x30d40", value: "0x0" };
function json(value: unknown) { return new Response(JSON.stringify(value)); }
function result(value: unknown) { return json({ jsonrpc: "2.0", id: 1, result: value }); }
function errorKind(kind: EvmReadErrorKind) { return (error: unknown) => error instanceof EvmReadError && error.kind === kind; }

test("maps four port methods to exact JSON-RPC requests", async () => {
    const sent: unknown[] = [];
    const reader = createHttpEvmReader(URL, { fetch: async (url, init) => {
        assert.equal(url, URL); assert.equal(init.method, "POST");
        assert.equal(init.redirect, "error"); assert.equal(init.credentials, "omit");
        assert.equal(init.cache, "no-store"); assert.equal(init.referrerPolicy, "no-referrer");
        assert.equal(new Headers(init.headers).get("content-type"), "application/json");
        assert.ok(init.signal);
        sent.push(JSON.parse(String(init.body)));
        return result("0x0");
    } });
    await reader.chainId(); await reader.block("latest"); await reader.block("0x20");
    await reader.code(TARGET, "0x20"); await reader.call(TX, "0x20");
    assert.deepEqual(sent, [
        ["eth_chainId", []], ["eth_getBlockByNumber", ["latest", false]],
        ["eth_getBlockByNumber", ["0x20", false]], ["eth_getCode", [TARGET, "0x20"]],
        ["eth_call", [TX, "0x20"]],
    ].map(([method, params]) => ({jsonrpc:"2.0", id:1, method, params})));
    assert.deepEqual(Object.keys(reader).sort(), ["block", "call", "chainId", "code"]);
    assert.equal(Object.isFrozen(reader), true);
});

test("supports HTTPS and requires explicit permission for literal HTTP loopback", () => {
    for (const url of ["http://rpc.example", "http://127.0.0.1:8545", "ftp://rpc.example", "not a url", "https://user:pass@rpc.example/", "https://rpc.example/?token=secret", "https://rpc.example/#x"]) {
        assert.throws(() => createHttpEvmReader(url), errorKind("invalid-request"));
    }
    assert.throws(() => createHttpEvmReader("http://localhost:8545", { allowLocalHttp: true }), errorKind("invalid-request"));
    assert.throws(() => createHttpEvmReader("http://192.168.0.1", { allowLocalHttp: true }), errorKind("invalid-request"));
    for (const url of ["http://127.0.0.1:8545", "http://[::1]:8545"]) {
        assert.doesNotThrow(() => createHttpEvmReader(url, { allowLocalHttp: true }));
    }
});

test("invalid budgets are rejected before transport", () => {
    for (const options of [{ timeoutMs: 0 }, { timeoutMs: 60001 }, { timeoutMs: NaN }, { maxResponseBytes: 0 }, { maxResponseBytes: 2097153 }, { maxResponseBytes: 1.5 }]) {
        assert.throws(() => createHttpEvmReader(URL, options), errorKind("invalid-request"));
    }
});

test("invalid request fields never reach fetch", async () => {
    let requests = 0;
    const reader = createHttpEvmReader(URL, { fetch: async () => { requests++; return result("0x"); } });
    for (const action of [() => reader.block("pending"), () => reader.block("0x01"), () => reader.code("0x1234", "0x20"), () => reader.code(TARGET, "latest"), () => reader.call(TX, "latest"), () => reader.call({...TX,value:"0x1"}, "0x20"), () => reader.call({...TX,gas:"0x30d41"}, "0x20"), () => reader.call({...TX,gas:"0x0"}, "0x20"), () => reader.call({...TX,data:"0x1"}, "0x20"), () => reader.call({...TX,data:"0x"+"aa".repeat(4097)}, "0x20"), () => reader.call({...TX, extra: true} as typeof TX, "0x20")]) {
        await assert.rejects(action(), errorKind("invalid-request"));
    }
    assert.equal(requests, 0);
});

test("integrates with the deterministic collector at exactly one height", async () => {
    const observed: string[] = [];
    const reader = createHttpEvmReader(URL, { fetch: async (_, init) => {
        const {method,params} = JSON.parse(String(init.body)); observed.push(method);
        if (method === "eth_chainId") return result("0x2648");
        if (method === "eth_getBlockByNumber") return result(HEADER);
        assert.equal(params[1], "0x20");
        if (method === "eth_getCode") return result("0x6000");
        return result(WORD);
    } });
    const evidence = await observeContract(reader, {chainId:9800n,address:TARGET,sourceId:"http-fixture"});
    assert.equal(evidence.observation.ownerProbe.result.kind,"returned-address");
    assert.deepEqual(observed,["eth_chainId","eth_getBlockByNumber","eth_getCode","eth_call","eth_getBlockByNumber","eth_chainId"]);
});

test("passes result representations unchanged to the domain", async () => {
    for (const value of [null, false, 0, "", "0xabc", { unknown: true }]) {
        const reader = createHttpEvmReader(URL, {fetch: async () => result(value)});
        assert.deepEqual(await reader.chainId(), value);
    }
});

test("rejects invalid JSON-RPC version, id and result/error shape", async () => {
    for (const value of [null, [], [{jsonrpc:"2.0",id:1,result:0}], {}, {jsonrpc:"1.0",id:1,result:0}, {jsonrpc:"2.0",id:"1",result:0}, {jsonrpc:"2.0",id:2,result:0}, {jsonrpc:"2.0",id:1}, {jsonrpc:"2.0",id:1,result:0,error:null}, {jsonrpc:"2.0",id:1,error:null}, {jsonrpc:"2.0",id:1,error:{code:"-1",message:"x"}}, {jsonrpc:"2.0",id:1,error:{code:-1.5,message:"x"}}, {jsonrpc:"2.0",id:1,error:{code:-1}}]) {
        await assert.rejects(createHttpEvmReader(URL,{fetch:async()=>json(value)}).chainId(), errorKind("invalid-envelope"));
    }
});

test("provider errors are sanitized and not retried", async () => {
    let count=0;
    const reader=createHttpEvmReader(URL,{fetch:async()=>{count++;return json({jsonrpc:"2.0",id:1,error:{code:-32000,message:"secret URL",data:"secret key"}});}});
    await assert.rejects(reader.chainId(), (error: unknown) => {
        assert.ok(error instanceof EvmReadError); assert.equal(error.kind,"rpc-error");
        assert.equal(error.message.includes("secret"),false); return true;
    });
    assert.equal(count,1);
});

test("network exceptions are sanitized and not retried", async () => {
    let count=0;
    const reader=createHttpEvmReader(URL,{fetch:async()=>{count++;throw new Error("secret endpoint");}});
    await assert.rejects(reader.chainId(), (error: unknown) => {
        assert.ok(error instanceof EvmReadError); assert.equal(error.kind,"transport");
        assert.equal(error.message.includes("secret"),false); return true;
    });
    assert.equal(count,1);
});

test("HTTP failures and redirects are rejected without parsing provider body", async () => {
    for (const status of [301, 403, 429, 500]) {
        await assert.rejects(createHttpEvmReader(URL,{fetch:async()=>new Response("secret",{status})}).chainId(), (error:unknown)=>{
            assert.ok(error instanceof EvmReadError); assert.equal(error.kind,"http-status"); assert.equal(error.status,status); return true;
        });
    }
});

test("rejects malformed JSON, empty bodies and invalid UTF-8", async () => {
    for (const body of ["{", "", new Uint8Array([0xc3,0x28])]) {
        await assert.rejects(createHttpEvmReader(URL,{fetch:async()=>new Response(body)}).chainId(),errorKind("invalid-json"));
    }
});

test("accepts fragmented JSON at exactly the byte limit", async () => {
    const bytes=new TextEncoder().encode(JSON.stringify({jsonrpc:"2.0",id:1,result:"é"}));
    const reader=createHttpEvmReader(URL,{maxResponseBytes:bytes.length,fetch:async()=>new Response(new ReadableStream({start(c){for(const byte of bytes)c.enqueue(Uint8Array.of(byte));c.close();}}))});
    assert.equal(await reader.chainId(),"é");
});

test("declared oversized body is rejected and cancelled", async () => {
    let cancelled=false;
    const reader=createHttpEvmReader(URL,{maxResponseBytes:64,fetch:async()=>new Response(new ReadableStream({cancel(){cancelled=true;}}),{headers:{"content-length":"65"}})});
    await assert.rejects(reader.chainId(),errorKind("response-too-large"));
    assert.equal(cancelled,true);
});

test("actual streamed byte budget applies even with misleading content-length", async () => {
    let cancelled=false;
    const reader=createHttpEvmReader(URL,{maxResponseBytes:64,fetch:async()=>new Response(new ReadableStream({start(c){c.enqueue(new Uint8Array(32));c.enqueue(new Uint8Array(33));},cancel(){cancelled=true;}}),{headers:{"content-length":"1"}})});
    await assert.rejects(reader.chainId(),errorKind("response-too-large"));
    assert.equal(cancelled,true);
});

test("deadline covers stalled fetch and aborts signal", async () => {
    let signal: AbortSignal | null | undefined;
    const reader=createHttpEvmReader(URL,{timeoutMs:20,fetch:async(_,init)=>{signal=init.signal;return new Promise<Response>(()=>{});}});
    await assert.rejects(reader.chainId(),errorKind("timeout"));
    assert.equal(signal?.aborted,true);
});

test("deadline covers stalled response body and cancels the stream", async () => {
    let cancelled=false;
    const reader=createHttpEvmReader(URL,{timeoutMs:20,fetch:async()=>new Response(new ReadableStream({start(c){c.enqueue(new TextEncoder().encode("{"));},cancel(){cancelled=true;}}))});
    await assert.rejects(reader.chainId(),errorKind("timeout"));
    assert.equal(cancelled,true);
});

test("unavailable owner call stays distinct from unavailable code", async () => {
    for(const failed of ["eth_call","eth_getCode"]){
        const reader=createHttpEvmReader(URL,{fetch:async(_,init)=>{
            const {method}=JSON.parse(String(init.body));
            if(method===failed)return json({jsonrpc:"2.0",id:1,error:{code:-32000,message:"secret"}});
            return result(method==="eth_chainId"?"0x2648":method==="eth_getBlockByNumber"?HEADER:method==="eth_getCode"?"0x6000":WORD);
        }});
        const pending=observeContract(reader,{chainId:9800n,address:TARGET,sourceId:"fixture"});
        if(failed==="eth_getCode")await assert.rejects(pending,errorKind("rpc-error"));
        else {const evidence=await pending;assert.deepEqual(evidence.observation.ownerProbe.result,{kind:"call-unavailable"});assert.equal(evidence.evidenceJson.includes("secret"),false);}
    }
});

test("real loopback HTTP POST works and redirects are not followed", async () => {
    let redirected=0;
    const server=createServer((req,res)=>{
        if(req.url==="/redirect"){res.writeHead(302,{location:"/destination"});res.end();return;}
        if(req.url==="/destination")redirected++;
        let body="";req.on("data",chunk=>{body+=chunk;});req.on("end",()=>{
            const input=JSON.parse(body);
            res.setHeader("content-type","application/json");res.end(JSON.stringify({jsonrpc:"2.0",id:input.id,result:input.method}));
        });
    });
    await new Promise<void>((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve);});
    try{
        const location=server.address();assert.ok(location&&typeof location!=="string");
        const base=`http://127.0.0.1:${location.port}`;
        assert.equal(await createHttpEvmReader(base,{allowLocalHttp:true}).chainId(),"eth_chainId");
        await assert.rejects(createHttpEvmReader(base+"/redirect",{allowLocalHttp:true}).chainId(),errorKind("transport"));
        assert.equal(redirected,0);
    }finally{server.closeAllConnections();await new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve()));}
});
