# q2/nonce protected issuance

This local Solana program issues a fixed-supply Token-2022 mint. Each balance sits in a registered token account with its own program-derived vault authority. Issuance mints the full supply into the first vault and revokes mint authority in the same transaction. The mint has no freeze authority. The only program entry point that signs an outgoing transfer sends to a registered vault of the same mint after successful ML-DSA-65 verification. There is no transfer-hook extension, ordinary-wallet withdrawal, delegate, recovery, market or pool route in this build.

Each holding stores immutable SHA-256 commitments to the holder and agent public keys. Registration carries the original mint's agent commitment forward. Holder authorization signs SHA-256 over the concatenation of the ASCII domain `q2/nonce.transfer.v1`, program address, mint, sender holding address, recipient holding address, little-endian sequence and amount. Addresses occupy 32 bytes and integers occupy eight bytes. Transaction success advances the source sequence atomically. Use a distinct program address per deployment. A deployment with an upgrade authority also trusts the holder of that authority.

Agent receipts use an independent ML-DSA-65 key and bind the task output to the program, mint and issuing holding in the signed JSON payload. The receipt verifier reads that holding and compares the public-key commitment before checking the signature. A verified receipt attests to authorship and integrity. A persistent agent worker is a separate service.

## Try the validator workspace

The checked-in SBF binary is for local testing. Start a private validator with a fresh ledger and the test program address below. Use local test funds. Session keys in the workspace are disposable; keep the tab open for the duration of a run.

```sh
solana-test-validator --bind-address 127.0.0.1 --rpc-port 8899 \
  --ledger /tmp/q2-local-ledger \
  --bpf-program D7sWkoxzfy7JWTgse5k5ZRxyDp3rbQGNTqn1SqtZGNin protocol/build/q2-local.so
```

From the repository root run `python -m http.server 4177 --bind 127.0.0.1`, visit `http://127.0.0.1:4177/app/launch/` and enter a name, symbol, fixed supply and agent task. The validator settings contain the test program address. Review and confirm the local launch, send units to the second vault, then sign a receipt. The confirmed launch profile can be downloaded or viewed in Board and Registry on the same device. A second tab can verify the saved receipt using the same program and validator. The browser only connects to the loopback RPC and uses a freshly generated fee payer funded by its test faucet.

## Rebuild and test

`build.sh` uses the C headers and linker script from Solana SDK 1.18.26 and LLVM from Anza platform-tools v1.57. Set `SDK` to the SDK's `sbf/c` directory and `LLVM` to the toolchain's `llvm/bin` if installed elsewhere.

```sh
bash protocol/build.sh
python -m pip install solders==0.26.0
python protocol/tests/local.py /tmp/q2-sbf/q2.so
```

The test runs SBF and Token-2022 in LiteSVM. It uses Node 22+ to generate independent ML-DSA signatures with the browser's pinned noble library. Fixed test seeds are public. It checks mint authority revocation, issuance, transfers, invalid signatures, mutated amount, replay, use of the agent key for a transfer and attempted direct spending. An additional browser test was run against Agave test-validator 4.4.1.

## Verification account

A temporary, program-owned 32 KiB account accepts sequential uploads from its designated writer. Once sealed, uploaded bytes are immutable. The program checks signature encoding and norms, transforms the challenge and response, then verifies six rows of the ML-DSA-65 matrix. The final challenge comparison sets the verified flag. Settlement consumes the sequence in the source holding. The temporary account can be closed to its original refund address. The browser signs each local transaction with its disposable fee payer. Production batch submission and durable key custody are not configured.

The clean C routines in `vendor/` are from PQClean commit `0586a824fc0d49df0b6b6e9179d8d15d06d0974f`, under the supplied licenses and notices. The staged verifier in `program.c` adapts the operations in PQClean's ML-DSA-65 verify routine to the per-instruction compute budget. This project-specific program has not undergone independent security review.
