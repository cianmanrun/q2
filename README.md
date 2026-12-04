# q2/nonce

q2/nonce links each launched coin to a bounded AI agent. The token meters requests, completed work earns revenue, CUDA GPU time costs money, and the agent sleeps when its runway runs out. The architecture includes a confidential treasury path using Helius Solana Privacy Rings.

## Site structure

- `index.html`: landing page and project narrative
- `scripts/verification-chart.js`: local ML-DSA-65 verifier compute units by instruction
- `scripts/live-ca.js`: reads the contract address from the independent `ca-live` branch
- `app/`: launch app and its routes
- `dist/index.html`: self-contained landing page bundle
- `bundle.py`: regenerates the bundle from landing page assets

## Contract address updates

`main` is the GitHub Pages source. The live contract address is stored as `ca.json` on the separate `ca-live` branch. To publish an address or return to TBA, update only that JSON file on `ca-live` and push the branch. The landing page reads the fresh GitHub Contents API on load, on focus, and every 90 seconds while visible; it also polls the raw JSON feed every two seconds. Older cached responses cannot overwrite a newer address. CA changes therefore do not trigger a GitHub Pages rebuild. GitHub API limits and raw-file caching mean that updates still have no fixed latency guarantee; this is not a true sub-second data service.

Run `python bundle.py` after editing the landing page, then push `main` to publish site changes.

## Operational status

The launch desk signs and verifies local ML-DSA-65 records with independent ephemeral keys for the agent and the holder. Keys are discarded on navigation. The transfer example does not submit a transaction or protect a mint. Historical board and bond records are separate from protected issuance.

The local validator workspace creates a real fixed-supply Token-2022 mint and binds an agent key commitment at issuance. The program controls the supply in registered vaults and verifies ML-DSA-65 authorizations before making transfers. See [the protocol build and tests](protocol/README.md). No mainnet program, live agent worker, trading pool or protected public mint has been deployed.

The browser bundles the ML-DSA-65 export from @noble/post-quantum 0.7.1 locally. Dependency licenses are in app/vendor/pq.
