import { ml_dsa65 } from "../vendor/pq/ml-dsa65.js";

const encode = text => new TextEncoder().encode(text);
const hash = async bytes => new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
function decodeHex(value, length) {
  if(typeof value!=="string" || value.length!==length*2 || !/^[a-f0-9]+$/i.test(value)) throw Error("Malformed receipt encoding.");
  return Uint8Array.from(value.match(/../g), pair=>parseInt(pair,16));
}
async function verifyReceipt(rpc,api,program,record) {
  const {payload,publicKey,signature}=record;
  if(payload?.domain!=="q2/nonce.agent-receipt.v1" || payload.program!==program.toBase58()) throw Error("Receipt domain or deployment mismatch.");
  const owner=await rpc.getAccountInfo(new api.PublicKey(payload.holding));
  if(!owner || !owner.owner.equals(program) || owner.data.length!==144 ||
     new DataView(owner.data.buffer,owner.data.byteOffset).getBigUint64(0,true)!==0x31544c5541563251n ||
     !new api.PublicKey(owner.data.subarray(8,40)).equals(new api.PublicKey(payload.mint))) throw Error("The registered holding and mint do not match.");
  const pk=decodeHex(publicKey,1952);
  if(hex(owner.data.subarray(104,136))!==hex(await hash(pk)) ||
     !ml_dsa65.verify(decodeHex(signature,3309),encode(JSON.stringify(payload)),pk)) throw Error("Agent identity or signature mismatch.");
}
const join = (...arrays) => new Uint8Array(arrays.flatMap(a => [...a]));
const u64 = n => {
  const buffer = new Uint8Array(8);
  new DataView(buffer.buffer).setBigUint64(0, BigInt(n), true);
  return buffer;
};
const meta = (pubkey,isSigner=false,isWritable=false) => ({pubkey,isSigner,isWritable});
const web3Script = new URL("../vendor/solana/web3.iife.js", import.meta.url);
let library;
function loadWeb3() {
  if (!library) library = new Promise((resolve,reject) => {
    const script=document.createElement("script");
    script.src=web3Script.href;
    script.onload=()=>resolve(window.solanaWeb3);
    script.onerror=()=>{library=null;reject(Error("Could not load the Solana client."));};
    document.head.append(script);
  });
  return library;
}
async function confirmedSend(client, instructions, signers=[]) {
  const {api,rpc,payer} = client;
  const block = await rpc.getLatestBlockhash("confirmed");
  const tx = new api.Transaction({feePayer:payer.publicKey, recentBlockhash:block.blockhash});
  tx.add(api.ComputeBudgetProgram.setComputeUnitLimit({units:1400000}),...instructions);
  tx.sign(payer,...signers);
  const signature = await rpc.sendRawTransaction(tx.serialize(), {preflightCommitment:"confirmed"});
  for(let attempt=0;attempt<120;attempt++) {
    const {value:[status]}=await rpc.getSignatureStatuses([signature]);
    if(status?.err) throw Error("Validator rejected transaction: "+JSON.stringify(status.err));
    if(status && ["confirmed","finalized"].includes(status.confirmationStatus)) return signature;
    if(await rpc.getBlockHeight("confirmed")>block.lastValidBlockHeight) throw Error("Transaction expired. Start a new local run.");
    await new Promise(resolve=>setTimeout(resolve,350));
  }
  throw Error("Confirmation timed out for "+signature);
}
const instruction = (c,data,keys)=>new c.api.TransactionInstruction({programId:c.program,keys,data});
async function account(c, key, space, owner) {
  return c.api.SystemProgram.createAccount({fromPubkey:c.payer.publicKey,newAccountPubkey:key.publicKey,
    lamports:await c.rpc.getMinimumBalanceForRentExemption(space),space,programId:owner});
}
function newHolder(c) {
  const state=c.api.Keypair.generate(), vault=c.api.Keypair.generate();
  const [authority]=c.api.PublicKey.findProgramAddressSync([encode("vault"),state.publicKey.toBytes()],c.program);
  return {state,vault,authority,keys:ml_dsa65.keygen()};
}
function accounts(c,h,init=false,launch=false) {
  return [meta(h.state.publicKey,init,true),meta(h.vault.publicKey,init,true),meta(c.mint.publicKey,launch,launch),meta(h.authority),meta(c.token)];
}
async function setup(programText, progress) {
  const api=await loadWeb3();
  const rpc=new api.Connection("http://127.0.0.1:8899","confirmed");
  const genesis=await rpc.getGenesisHash();
  if (["5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp","EtWTRABZaYq6iMfeYKouRu166VU2xqa1","4uhcVJyU9pJkvQyS88uRDiswHXSCkY3z"].some(prefix=>genesis.startsWith(prefix))) throw Error("Use a private local validator.");
  const program=new api.PublicKey(programText);
  if(!(await rpc.getAccountInfo(program))?.executable) throw Error("The q2 program is missing from this validator.");
  const c={api,rpc,program,token:new api.PublicKey("TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"),
    payer:api.Keypair.generate(),mint:api.Keypair.generate(),agent:ml_dsa65.keygen()};
  progress("Requesting local test SOL?");
  await rpc.requestAirdrop(c.payer.publicKey,api.LAMPORTS_PER_SOL);
  for(let i=0;i<40 && !(await rpc.getBalance(c.payer.publicKey));i++) await new Promise(r=>setTimeout(r,300));
  c.sender=newHolder(c);c.receiver=newHolder(c);
  const s=c.sender,r=c.receiver;
  progress("Issuing 1,000 fixed-supply base units and binding the agent key?");
  await confirmedSend(c,[await account(c,s.state,144,program),await account(c,s.vault,165,c.token),await account(c,c.mint,82,c.token),
    instruction(c,join([10],await hash(s.keys.publicKey),await hash(c.agent.publicKey),u64(1000),[0]),accounts(c,s,true,true))],[s.state,s.vault,c.mint]);
  progress("Registering the recipient?s independently controlled vault?");
  await confirmedSend(c,[await account(c,r.state,144,program),await account(c,r.vault,165,c.token),
    instruction(c,join([11],await hash(r.keys.publicKey)),[...accounts(c,r,true),meta(s.state.publicKey)])],[r.state,r.vault]);
  return c;
}
async function transfer(c,amount,progress) {
  const s=c.sender,r=c.receiver, state=await c.rpc.getAccountInfo(s.state.publicKey);
  const sequence=state.data.subarray(136,144);
  const fields=join(sequence,u64(amount));
  const message=await hash(join(encode("q2/nonce.transfer.v1"),c.program.toBytes(),c.mint.publicKey.toBytes(),
    s.state.publicKey.toBytes(),r.state.publicKey.toBytes(),fields));
  const data=join(s.keys.publicKey,ml_dsa65.sign(message,s.keys.secretKey));
  const proof=c.api.Keypair.generate();
  const record=meta(proof.publicKey,false,true), refund=meta(c.payer.publicKey,true,true);
  await confirmedSend(c,[await account(c,proof,32768,c.program),instruction(c,join([0],message),[meta(proof.publicKey,true,true),refund])],[proof]);
  try {
    for(let offset=0;offset<data.length;offset+=800) {
      progress("Uploading proof "+Math.min(offset+800,data.length)+" / "+data.length+" bytes?");
      await confirmedSend(c,[instruction(c,join([1,offset&255,offset>>8],data.subarray(offset,offset+800)),[record,refund])]);
    }
    for(let i=0;i<7;i++){
      progress("Verifying ML-DSA-65 on the validator ? "+(i+1)+" / 7?");
      await confirmedSend(c,[instruction(c,[i===0?2:3],[record])]);
    }
    return await confirmedSend(c,[instruction(c,join([12],fields),[...accounts(c,s),meta(proof.publicKey),meta(r.state.publicKey),meta(r.vault.publicKey,false,true)])]);
  } finally {
    try {await confirmedSend(c,[instruction(c,[4],[record,refund])]);} catch {progress("The validator did not confirm the proof account rent refund.");}
  }
}
class ValidatorDesk extends HTMLElement {
  connectedCallback() {
    this.innerHTML=`<section class="section"><h2 class="t-heading">Run on a local Solana validator</h2>
<p>Issue 1,000 test units, move them between two protected vaults, and sign a receipt with the registered agent. Requires a validator running on this computer at 127.0.0.1:8899 with the q2 program loaded. Session keys use local test funds.</p>
<p><a class="lnk" href="https://github.com/cianmanrun/q2/blob/main/protocol/README.md" target="_blank" rel="noopener noreferrer">Validator setup and protocol source</a></p>
<label>Local program ID <input name="program" autocomplete="off" placeholder="Program address"></label>
<button type="button" data-launch>Issue test supply</button>
<div hidden data-active><label>Base units to send <input name="units" value="25" inputmode="numeric"></label>
<button type="button" data-transfer>Authorize and transfer</button>
<label>Completed task <input name="work" maxlength="240" placeholder="Describe the result"></label>
<button type="button" data-receipt>Sign and check agent receipt</button></div>
<details><summary>Verify a saved agent receipt</summary>
<p>Use the same validator and enter its program ID above. The public record can be checked in a new session.</p>
<label>Receipt JSON <input name="receipt-file" type="file" accept=".json,application/json"></label>
<button type="button" data-read>Verify saved receipt</button></details>
<p aria-live="polite" data-progress></p><pre data-report style="white-space:pre-wrap;overflow-wrap:anywhere"></pre></section>`;
    const get=s=>this.querySelector(s);
    const say=text=>{get('[data-progress]').textContent=text;};
    let client,busy=false;
    this.onclick=async event=>{
      const button=event.target.closest('button');
      if(!button || busy)return;
      busy=true;button.disabled=true;
      try {
        if(button.hasAttribute('data-read')){
          const file=get('[name=receipt-file]').files[0];if(!file || file.size>65536)throw Error("Choose a receipt JSON file under 64 KiB.");
          const api=await loadWeb3();
          await verifyReceipt(new api.Connection("http://127.0.0.1:8899","confirmed"),api,new api.PublicKey(get('[name=program]').value.trim()),JSON.parse(await file.text()));
          say("Saved receipt verified against the mint and registered agent key.");return;
        } else if(button.hasAttribute('data-launch')){
          client=await setup(get('[name=program]').value.trim(),say);
          get('[data-active]').hidden=false;say("Local token issued and agent registered.");
        } else if(button.hasAttribute('data-transfer')){
          const value=get('[name=units]').value.trim();
          if(!/^[1-9][0-9]{0,3}$/.test(value)||Number(value)>1000)throw Error("Enter 1 to 1,000 base units.");
          const signature=await transfer(client,BigInt(value),say);say("Confirmed transfer "+signature);
        } else {
          const work=get('[name=work]').value.trim();if(!work)throw Error("Enter a task result.");
          const payload={domain:"q2/nonce.agent-receipt.v1",program:client.program.toBase58(),mint:client.mint.publicKey.toBase58(),holding:client.sender.state.publicKey.toBase58(),nonce:crypto.randomUUID(),work};
          const message=encode(JSON.stringify(payload));
          const signature=ml_dsa65.sign(message,client.agent.secretKey);
          const record={payload,publicKey:hex(client.agent.publicKey),signature:hex(signature)};
          await verifyReceipt(client.rpc,client.api,client.program,record);
          const url=URL.createObjectURL(new Blob([JSON.stringify(record,null,2)],{type:'application/json'}));
          const a=document.createElement('a');a.href=url;a.download='q2-agent-receipt.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
          say("Signature verified against the agent key bound to this mint. Receipt downloaded.");
        }
        if(client){
          const balance=async h=>(await client.rpc.getTokenAccountBalance(h.vault.publicKey)).value.amount;
          get('[data-report]').textContent='Mint: '+client.mint.publicKey.toBase58()+'\nHolder balance: '+await balance(client.sender)+'\nRecipient balance: '+await balance(client.receiver);
        }
      } catch(error){say(error.message==="Failed to fetch"?"Local validator unavailable. Check the RPC and browser local-network permission.":error.message);}
      finally {busy=false;button.disabled=button.hasAttribute('data-launch')&&!!client;}
    };
  }
}
customElements.define("validator-desk",ValidatorDesk);
