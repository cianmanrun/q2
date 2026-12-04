export const launchForm = `<header class="launch-heading"><h1>Launch a coin</h1>
<p>Issue a fixed-supply token and register its AI agent. Both use independent post-quantum signing keys.</p></header>
<div class="launch-grid">
<form class="issue-form">
<fieldset data-fields><legend>Token details</legend>
<div class="field-pair"><label>Token name<input name="coin-name" required maxlength="32" placeholder="e.g. Orbit"></label>
<label>Symbol<input name="symbol" required maxlength="10" pattern="[A-Za-z0-9]{1,10}" placeholder="ORBIT" autocapitalize="characters"></label></div>
<label>Token image <small>Optional</small><span class="art-field"><span data-art-icon aria-hidden="true">+</span><span data-art-text>Choose artwork <small>PNG, JPG or WebP &middot; max 4 MB</small></span><input name="art" type="file" accept="image/png,image/jpeg,image/webp"></span></label>
<label>Fixed supply<input name="supply" required inputmode="numeric" pattern="[1-9][0-9]{0,14}" value="1000"><small>Whole tokens. The mint authority is revoked at issuance.</small></label>
</fieldset>
<fieldset data-fields><legend>Agent identity</legend><label>Agent task<textarea name="mission" required maxlength="240" rows="2" placeholder="What work will this agent sign for?"></textarea></label>
<small>The name, symbol, artwork and task are saved in the local launch profile. The mint records the agent key commitment.</small></fieldset>
<details class="network-settings"><summary>Validator settings</summary><label>Local program ID<input name="program" required value="D7sWkoxzfy7JWTgse5k5ZRxyDp3rbQGNTqn1SqtZGNin" autocomplete="off"></label>
<p>Requires the q2 program at 127.0.0.1:8899. The local faucet funds a session wallet. Closing this tab discards its keys. <a class="lnk" href="https://github.com/cianmanrun/q2/blob/main/protocol/README.md" target="_blank" rel="noopener noreferrer">Setup guide &#8599;</a></p></details>
<button class="primary-issue" type="submit" data-launch>Review launch &#8594;</button>
<button type="button" data-edit hidden>Edit details</button>
<p aria-live="polite" data-progress></p>
</form>
<aside class="launch-preview" aria-label="Launch preview"><div class="preview-top">Launch preview</div>
<div class="preview-avatar"><img alt="" hidden><span aria-hidden="true">q2</span></div>
<h2 data-name>Your token</h2><p class="preview-symbol" data-symbol>$SYMBOL</p>
<dl><div><dt>Network</dt><dd>Solana local</dd></div><div><dt>Fixed supply</dt><dd data-supply>1,000</dd></div><div><dt>Signature</dt><dd>ML-DSA-65</dd></div><div><dt>Funding</dt><dd>Test SOL</dd></div></dl>
<p class="preview-task" data-mission>Agent task will appear here.</p>
</aside></div>
<section class="section launch-result" hidden data-active><h2>Launch confirmed</h2><pre data-report></pre>
<button type="button" data-download>Download launch profile</button><h3>Protected transfer</h3>
<label>Units to send<input name="units" value="25" inputmode="numeric"></label><button type="button" data-transfer>Authorize transfer</button>
<h3>Agent receipt</h3><label>Completed task<input name="work" maxlength="240" placeholder="Describe the result"></label>
<button type="button" data-receipt>Sign and download receipt</button></section>
<details class="secondary-tool"><summary>Verify a saved agent receipt</summary><p>Check a receipt against the mint and agent key on your local validator.</p>
<label>Receipt JSON<input name="receipt-file" type="file" accept=".json,application/json"></label><button type="button" data-read>Verify receipt</button></details>`;
