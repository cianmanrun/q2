import "./validator-desk.js";
import { ml_dsa65 } from "../vendor/pq/ml-dsa65.js";

const encoder = new TextEncoder();
const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
const fromHex = value => {
  if (typeof value !== "string" || !/^(?:[a-f\d]{2})+$/i.test(value)) throw Error("Invalid hex encoding.");
  return Uint8Array.from(value.match(/../g), pair => parseInt(pair, 16));
};

class AuthorizationDesk extends HTMLElement {
  connectedCallback() {
    this.innerHTML = `<h1 class="t-headline">Launch a coin</h1>
<p class="mono-p">Each launch creates a fixed-supply token and binds its AI agent identity to the mint. The holder and agent get independent post-quantum keys.</p>
<p class="mono-p"><a class="lnk" href="#validator-launch">Issue a test coin on a local Solana validator</a>, or try holder and agent signatures below. These session keys authorize local examples only. Closing this page discards the keys.</p>
<section class="section"><h2 class="t-heading">01 / Identity</h2>
<form><label>Coin ticker <input name="ticker" required maxlength="10" pattern="[A-Za-z0-9]{1,10}" placeholder="ORBIT"></label>
<label>Agent task <input name="task" required maxlength="120" placeholder="Review a code change"></label>
<button>Create local key pair for each role</button></form></section>
<section class="section" hidden data-desk><h2 class="t-heading">02 / Sign a record</h2>
<p>Sign a task receipt as the agent, or an example transfer instruction as the holder. Each record has its own nonce. No wallet connection or funds are needed.</p>
<label>Task result <input name="result" maxlength="240" placeholder="Reviewed commit 1a2b3c"></label>
<button type="button" data-sign="agent">Sign task receipt</button>
<label>Example recipient identifier <input name="recipient" maxlength="100" placeholder="recipient-01"></label>
<label>Amount in base units <input name="amount" inputmode="numeric" maxlength="20" placeholder="100"></label>
<button type="button" data-sign="holder">Sign transfer instruction</button>
<h2 class="t-heading">03 / Verify locally</h2><p>Change a signed field and verify again to see the signature check fail. Verification checks this session’s public key.</p>
<label>Signed record <textarea rows="7" spellcheck="false"></textarea></label>
<button type="button" data-verify>Verify signature</button></section>
<p role="status" aria-live="polite"></p>
<section class="section"><h2 class="t-heading">Mainnet issuance</h2><p>Public issuance is closed. The Solana program has passed local Token-2022 issuance and transfer tests. A public deployment and wallet integration are still required.</p></section><validator-desk id="validator-launch"></validator-desk>`;
    const find = selector => this.querySelector(selector);
    const field = name => find('[name="'+name+'"]').value.trim();
    const say = message => { find('[role=status]').textContent = message; };
    const form = find('form');
    let keys, identity;
    form.onsubmit = event => {
      event.preventDefault();
      if (!field('task')) return say('Enter an agent task.');
      keys = {agent: ml_dsa65.keygen(), holder: ml_dsa65.keygen()};
      identity = {ticker: field('ticker').toUpperCase(), task: field('task')};
      for (const control of form.elements) control.disabled = true;
      find('[data-desk]').hidden = false;
      say('Two independent ML-DSA-65 keys created in this browser session.');
    };
    this.onclick = event => {
      const role = event.target.dataset.sign;
      try {
        if (role) {
          const fields = role === 'agent' ? {result: field('result')} : {recipient: field('recipient'), amount: field('amount')};
          if (Object.values(fields).some(value => !value)) throw Error('Fill in the fields for this record.');
          if (role === 'holder' && !/^[1-9]\d*$/.test(fields.amount)) throw Error('Use a positive whole number of base units.');
          const payload = {domain:'q2/nonce.local.v1', role, ...identity, nonce: crypto.randomUUID(), ...fields};
          const signature = ml_dsa65.sign(encoder.encode(JSON.stringify(payload)), keys[role].secretKey);
          find('textarea').value = JSON.stringify({payload,signature:hex(signature)},null,2);
          say('Record signed. Verify it below.');
        } else if (event.target.hasAttribute('data-verify')) {
          const {payload,signature} = JSON.parse(find('textarea').value);
          if (!['agent','holder'].includes(payload.role) || payload.domain !== 'q2/nonce.local.v1') throw Error('Unrecognized record type.');
          const valid = ml_dsa65.verify(fromHex(signature),encoder.encode(JSON.stringify(payload)),keys[payload.role].publicKey);
          say(valid ? 'Valid ML-DSA-65 signature for this session.' : 'Invalid signature. The record or signature has changed.');
        }
      } catch (error) { say('Could not verify or sign. '+error.message); }
    };
  }
}
customElements.define("authorization-desk", AuthorizationDesk);
