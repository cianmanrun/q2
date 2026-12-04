#include <solana_sdk.h>
#include "packing.h"
#include "symmetric.h"
#include "fips202.h"
#define ML(x) PQCLEAN_MLDSA65_CLEAN_##x
#define REQUIRE(c) do { if (!(c)) return ERROR_INVALID_ARGUMENT; } while(0)
#define PROOF_SIZE 32768
#define UPLOAD_SIZE (1952+3309)
enum { EMPTY, UPLOAD, MATRIX, VERIFIED };

/* The account is owned by this program. Client writes can only reach the
 * consecutive bytes of the public key and signature during UPLOAD. */
typedef struct {
    uint32_t stage, uploaded, row;
    SolPubkey refund;
    uint8_t message[32], keyhash[32], input[UPLOAD_SIZE], mu[64], packed[K * POLYW1_PACKEDBYTES];
    poly challenge, accumulator, term, operand;
    polyvecl z;
    polyveck hints;
} Proof;
_Static_assert(sizeof(Proof) <= PROOF_SIZE, "proof account too short");

/* PQClean requests short-lived SHAKE contexts. Solana resets its heap on every
 * instruction; bump allocation fits the bounded six verification steps. */
#include "runtime.h"

static bool equal(const void *left, const void *right, size_t len) {
    const uint8_t *a=left, *b=right;
    for (size_t i=0;i<len;i++) if (a[i]!=b[i]) return false;
    return true;
}
static void digest(const uint8_t *data, size_t len, uint8_t out[32]) {
    SolBytes part={data,len}; sol_sha256(&part,1,out);
}
static uint64_t begin_check(Proof *p) {
    const uint8_t *pk=p->input, *sig=p->input+1952;
    uint8_t c[CTILDEBYTES], tr[64], prefix[]={0,0};
    REQUIRE(p->stage==UPLOAD && p->uploaded==UPLOAD_SIZE);
    REQUIRE(!ML(unpack_sig)(c,&p->z,&p->hints,sig));
    REQUIRE(!ML(polyvecl_chknorm)(&p->z,GAMMA1-BETA));
    digest(pk,1952,p->keyhash);
    shake256(tr,sizeof(tr),pk,1952);
    shake256incctx st;
    shake256_inc_init(&st);
    shake256_inc_absorb(&st,tr,64);
    shake256_inc_absorb(&st,prefix,2);
    shake256_inc_absorb(&st,p->message,32);
    shake256_inc_finalize(&st);
    shake256_inc_squeeze(p->mu,64,&st);
    shake256_inc_ctx_release(&st);
    ML(poly_challenge)(&p->challenge,c);
    ML(poly_ntt)(&p->challenge);
    ML(polyvecl_ntt)(&p->z);
    p->row=0;
    p->stage=MATRIX;
    return SUCCESS;
}
static uint64_t check_row(Proof *p) {
    REQUIRE(p->stage==MATRIX && p->row<K);
    unsigned row=p->row;
    const uint8_t *pk=p->input;
    for (unsigned j=0;j<L;j++) {
        ML(poly_uniform)(&p->operand,pk,(row<<8)+j);
        ML(poly_pointwise_montgomery)(&p->term,&p->operand,&p->z.vec[j]);
        if (j==0) p->accumulator=p->term;
        else ML(poly_add)(&p->accumulator,&p->accumulator,&p->term);
    }
    ML(polyt1_unpack)(&p->operand,pk+32+row*POLYT1_PACKEDBYTES);
    ML(poly_shiftl)(&p->operand);
    ML(poly_ntt)(&p->operand);
    ML(poly_pointwise_montgomery)(&p->term,&p->challenge,&p->operand);
    ML(poly_sub)(&p->accumulator,&p->accumulator,&p->term);
    ML(poly_reduce)(&p->accumulator);
    ML(poly_invntt_tomont)(&p->accumulator);
    ML(poly_caddq)(&p->accumulator);
    ML(poly_use_hint)(&p->accumulator,&p->accumulator,&p->hints.vec[row]);
    ML(polyw1_pack)(p->packed+row*POLYW1_PACKEDBYTES,&p->accumulator);
    if (++p->row==K) {
        uint8_t actual[CTILDEBYTES];
        shake256incctx st;
        shake256_inc_init(&st);
        shake256_inc_absorb(&st,p->mu,64);
        shake256_inc_absorb(&st,p->packed,sizeof(p->packed));
        shake256_inc_finalize(&st);
        shake256_inc_squeeze(actual,sizeof(actual),&st);
        shake256_inc_ctx_release(&st);
        REQUIRE(equal(actual,p->input+1952,sizeof(actual)));
        p->stage=VERIFIED;
    }
    return SUCCESS;
}
#include "asset.h"
__attribute__((visibility("default"))) uint64_t entrypoint(const uint8_t *input) {
    SolAccountInfo a[10];
    SolParameters ix={.ka=a};
    REQUIRE(sol_deserialize(input,&ix,10) && ix.data_len && ix.ka_num);
    if (ix.data[0]>=10) return asset_instruction(&ix);
    REQUIRE(SolPubkey_same(a[0].owner,ix.program_id) && a[0].data_len==PROOF_SIZE && a[0].is_writable);
    Proof *p=(Proof*)a[0].data;
    switch(ix.data[0]) {
        case 0:
            REQUIRE(ix.data_len==33 && ix.ka_num==2 && p->stage==EMPTY && a[0].is_signer && a[1].is_signer);
            p->refund=*a[1].key; sol_memcpy(p->message,ix.data+1,32); p->stage=UPLOAD; return SUCCESS;
        case 1: {
            REQUIRE(ix.data_len>3 && ix.ka_num==2 && p->stage==UPLOAD && a[1].is_signer && SolPubkey_same(&p->refund,a[1].key));
            unsigned offset=ix.data[1]+256u*ix.data[2];
            REQUIRE(offset==p->uploaded && ix.data_len-3<=UPLOAD_SIZE-offset);
            sol_memcpy(p->input+offset,ix.data+3,ix.data_len-3); p->uploaded+=ix.data_len-3; return SUCCESS;
        }
        case 2: return begin_check(p);
        case 3: return check_row(p);
        case 4:
            REQUIRE(p->stage!=EMPTY && ix.ka_num==2 && a[1].is_signer && a[1].is_writable && SolPubkey_same(&p->refund,a[1].key) && !SolPubkey_same(a[0].key,a[1].key));
            REQUIRE(UINT64_MAX-*a[1].lamports>=*a[0].lamports);
            *a[1].lamports+=*a[0].lamports; *a[0].lamports=0; sol_memset(p,0,PROOF_SIZE); return SUCCESS;
        default: return ERROR_INVALID_INSTRUCTION_DATA;
    }
}
