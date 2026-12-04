#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")"
: "${LLVM:=$HOME/.cache/solana/v1.57/platform-tools/llvm/bin}"
: "${SDK:=$(find "$HOME/.cargo/registry/src" -path '*/solana-sdk-1.18.26/sbf/c' -print -quit)}"
OUT=${OUT:-/tmp/q2-sbf}
mkdir -p "$OUT"
flags=(-O2 -target sbf -mcpu=v1 -Wno-c23-extensions -fvisibility=hidden -include compat.h -ffreestanding -fno-builtin -fPIC -ffunction-sections -fdata-sections -I"$SDK/inc" -Ivendor -Wno-incompatible-library-redeclaration)
objects=()
for f in program.c vendor/{fips202,ntt,packing,poly,polyvec,rounding,reduce,symmetric-shake}.c; do
  o="$OUT/$(basename "${f%.c}").o"
  "$LLVM/clang" "${flags[@]}" -c "$f" -o "$o"
  objects+=("$o")
done
"$LLVM/ld.lld" -z notext -shared --Bdynamic --gc-sections --entry entrypoint -T "$SDK/sbf.ld" "${objects[@]}" -o "$OUT/q2.so"
