import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createClient} from '@supabase/supabase-js'
import {createAuthStorage} from '../web/src/authStorage.js'
const store=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)}}
const key='sb-test-auth-token'
const client=storage=>createClient('https://test.supabase.co','sb_publishable_test',{
 auth:{storage,storageKey:key,autoRefreshToken:false,persistSession:true,detectSessionInUrl:false},
 global:{fetch:async url=>new Response(JSON.stringify(String(url).includes('/token')?{...tokens,expires_in:3600,token_type:'bearer',user:{id:'11111111-1111-4111-8111-111111111111'}}:{id:'11111111-1111-4111-8111-111111111111',aud:'authenticated',email:'fixture@example.com'}),{headers:{'Content-Type':'application/json'}})},
})
const access=Buffer.from('{}').toString('base64url')+'.'+Buffer.from(JSON.stringify({exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')+'.'+Buffer.from('fixture-signature').toString('base64url')
const tokens={access_token:access,refresh_token:'fixture-refresh-token'}

test('remembered SDK session survives a new tab; logout clears both stores',async()=>{
 const local=store(),tab=store(),storage=createAuthStorage(local,tab)
 storage.setRemember(true)
 const db=client(storage)
 assert.equal((await db.auth.setSession(tokens)).error,null)
 assert.ok(local.getItem(key));assert.equal(tab.getItem(key),null)
 const reopened=client(createAuthStorage(local,store()))
 assert.equal((await reopened.auth.getSession()).data.session.refresh_token,tokens.refresh_token)
 // Local scope removes the client session even if server logout is unavailable.
 await reopened.auth.signOut({scope:'local'})
 assert.equal(local.getItem(key),null)
 assert.equal((await client(createAuthStorage(local,store())).auth.getSession()).data.session,null)
})
test('unremembered SDK session survives reload but not a fresh tab and removes old persistent tokens',async()=>{
 const local=store(),tab=store()
 local.setItem(key,'old token')
 const storage=createAuthStorage(local,tab)
 storage.getItem(key)
 storage.setRemember(false)
 assert.equal(local.getItem(key),null)
 const db=client(storage)
 assert.equal((await db.auth.setSession(tokens)).error,null)
 assert.equal(local.getItem(key),null);assert.ok(tab.getItem(key))
 assert.equal((await client(createAuthStorage(local,tab)).auth.getSession()).data.session.refresh_token,tokens.refresh_token)
 assert.equal((await client(createAuthStorage(local,store())).auth.getSession()).data.session,null)
 assert.equal(tab.getItem('password'),null)
})
test('existing persistent sessions keep their storage key and unrelated browser data remains intact',()=>{
 const local=store(),tab=store();local.setItem(key,'legacy');local.setItem('mambo.language','vi')
 const storage=createAuthStorage(local,tab)
 assert.equal(storage.getItem(key),'legacy')
 storage.setRemember(false);storage.setItem(key,'new');storage.removeItem(key)
 assert.equal(local.getItem(key),null);assert.equal(tab.getItem(key),null)
 assert.equal(local.getItem('mambo.language'),'vi')
})

test('token refresh stays in the selected session-only storage',async()=>{
 const local=store(),tab=store(),storage=createAuthStorage(local,tab)
 storage.setRemember(false)
 storage.setItem(key,JSON.stringify({...tokens,expires_at:1,user:{id:'11111111-1111-4111-8111-111111111111'}}))
 const db=client(storage)
 const result=await db.auth.getSession()
 assert.equal(result.error,null)
 assert.ok(result.data.session.expires_at>Math.floor(Date.now()/1000))
 assert.equal(local.getItem(key),null)
 assert.ok(JSON.parse(tab.getItem(key)).expires_at>1)
})

test('a temporary tab cannot erase a newer remembered login in another tab during refresh/logout',()=>{
 const local=store(),tab=store(),temporary=createAuthStorage(local,tab)
 temporary.setRemember(false);temporary.setItem(key,'temporary')
 const remembered=createAuthStorage(local,store())
 remembered.setRemember(true);remembered.setItem(key,'other-account')
 temporary.setItem(key,'refreshed-temporary')
 assert.equal(local.getItem(key),'other-account')
 temporary.removeItem(key)
 assert.equal(local.getItem(key),'other-account')
 assert.equal(tab.getItem(key),null)
})
