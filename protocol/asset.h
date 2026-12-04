/* Fixed-supply Token-2022 custody. Every token ever issued starts in a vault;
 * the only instruction that can sign for a vault sends to another registered
 * vault for the same mint. No delegate, freeze, burn or withdrawal instructions. */
typedef struct {
    uint64_t tag;
    SolPubkey mint, vault;
    uint8_t holder[32], agent[32];
    uint64_t sequence;
} Holding;
#define HOLDING_TAG 0x31544c5541563251ULL
static const SolPubkey TOKEN={{6,221,246,225,238,117,143,222,24,66,93,188,228,108,205,218,182,26,252,77,131,185,13,39,254,189,249,40,216,161,139,252}};
static uint64_t u64le(const uint8_t *p) {
    uint64_t result=0;
    for (unsigned i=0;i<8;i++) result|=((uint64_t)p[i])<<(8*i);
    return result;
}
static bool owned(const SolAccountInfo *a,const SolPubkey *owner,size_t size) {
    return SolPubkey_same(a->owner,owner) && a->data_len==size;
}
static bool holding(const SolAccountInfo *a,const SolPubkey *pid) {
    return owned(a,pid,sizeof(Holding)) && ((Holding*)a->data)->tag==HOLDING_TAG;
}
static uint64_t invoke_token(const SolParameters *ix,SolAccountMeta *metas,size_t count,
                             uint8_t *data,size_t len,SolSignerSeeds *signer) {
    SolInstruction instruction={(SolPubkey*)&TOKEN,metas,count,data,len};
    return sol_invoke_signed(&instruction,ix->ka,ix->ka_num,signer,signer?1:0);
}
#define CALL(op) do { uint64_t err=(op); if(err) return err; } while(0)
static uint64_t asset_instruction(const SolParameters *ix) {
    SolAccountInfo *a=ix->ka;
    /* state, vault, mint, vault-authority PDA, Token-2022, [origin or proof, destination-state, destination-vault] */
    REQUIRE(ix->ka_num>=5 && owned(a,ix->program_id,sizeof(Holding)) && a[0].is_writable);
    REQUIRE(owned(a+1,&TOKEN,165) && owned(a+2,&TOKEN,82) && SolPubkey_same(a[4].key,&TOKEN));
    SolSignerSeed seeds[]={{(uint8_t*)"vault",5},{a[0].key->x,32},{NULL,1}};
    uint8_t bump;
    SolPubkey authority;
    CALL(sol_try_find_program_address(seeds,2,ix->program_id,&authority,&bump));
    REQUIRE(SolPubkey_same(&authority,a[3].key));
    seeds[2].addr=&bump;
    SolSignerSeeds signer={seeds,3};
    Holding *h=(Holding*)a[0].data;
    uint8_t op=ix->data[0];
    if (op==10 || op==11) {
        REQUIRE(h->tag==0 && a[0].is_signer && a[1].is_signer && a[1].is_writable);
        REQUIRE(a[1].data[108]==0);
        uint8_t zero[32]={0};
        REQUIRE(ix->data_len==(op==10?74:33) && !equal(ix->data+1,zero,32));
        if(op==10) {
            REQUIRE(ix->ka_num==5 && a[2].is_signer && a[2].is_writable && a[2].data[45]==0);
            REQUIRE(u64le(ix->data+65)>0 && !equal(ix->data+33,zero,32) && !equal(ix->data+1,ix->data+33,32));
            uint8_t init[35]={20,0}; init[1]=ix->data[73];
            sol_memcpy(init+2,authority.x,32);
            SolAccountMeta mint[]={{a[2].key,true,false}};
            CALL(invoke_token(ix,mint,1,init,sizeof(init),NULL));
            sol_memcpy(h->agent,ix->data+33,32);
        } else {
            REQUIRE(ix->ka_num==6 && holding(a+5,ix->program_id));
            Holding *origin=(Holding*)a[5].data;
            REQUIRE(SolPubkey_same(&origin->mint,a[2].key) && !equal(ix->data+1,origin->agent,32));
            sol_memcpy(h->agent,origin->agent,32);
        }
        uint8_t init_vault[33]={18}; sol_memcpy(init_vault+1,authority.x,32);
        SolAccountMeta vault[]={{a[1].key,true,false},{a[2].key,false,false}};
        CALL(invoke_token(ix,vault,2,init_vault,sizeof(init_vault),NULL));
        if(op==10) {
            uint8_t issue[9]={7}; sol_memcpy(issue+1,ix->data+65,8);
            SolAccountMeta mint_to[]={{a[2].key,true,false},{a[1].key,true,false},{a[3].key,false,true}};
            CALL(invoke_token(ix,mint_to,3,issue,sizeof(issue),&signer));
            uint8_t revoke[]={6,0,0};
            SolAccountMeta auth[]={{a[2].key,true,false},{a[3].key,false,true}};
            CALL(invoke_token(ix,auth,2,revoke,sizeof(revoke),&signer));
        }
        h->mint=*a[2].key; h->vault=*a[1].key; h->tag=HOLDING_TAG;
        sol_memcpy(h->holder,ix->data+1,32);
        return SUCCESS;
    }
    REQUIRE(op==12 && ix->data_len==17 && ix->ka_num==8);
    REQUIRE(holding(a,ix->program_id) && holding(a+6,ix->program_id));
    Holding *to=(Holding*)a[6].data;
    REQUIRE(SolPubkey_same(&h->vault,a[1].key) && SolPubkey_same(&h->mint,a[2].key) && SolPubkey_same(&h->mint,&to->mint));
    REQUIRE(SolPubkey_same(&to->vault,a[7].key) && !SolPubkey_same(a[6].key,a[0].key));
    REQUIRE(owned(a+5,ix->program_id,PROOF_SIZE));
    Proof *proof=(Proof*)a[5].data;
    REQUIRE(proof->stage==VERIFIED && equal(proof->keyhash,h->holder,32));
    REQUIRE(u64le(ix->data+1)==h->sequence && h->sequence<UINT64_MAX && u64le(ix->data+9)>0);
    /* Bind the program, fixed mint, both immutable holding accounts, exact
     * amount and next sequence. Domains are distinct from agent receipts. */
    static const uint8_t domain[]="q2/nonce.transfer.v1";
    SolBytes parts[]={{domain,sizeof(domain)-1},{ix->program_id->x,32},{h->mint.x,32},
                      {a[0].key->x,32},{a[6].key->x,32},{ix->data+1,16}};
    uint8_t expected[32]; sol_sha256(parts,6,expected);
    REQUIRE(equal(expected,proof->message,32));
    uint8_t transfer[10]={12}; sol_memcpy(transfer+1,ix->data+9,8); transfer[9]=a[2].data[44];
    SolAccountMeta accounts[]={{a[1].key,true,false},{a[2].key,false,false},
                               {a[7].key,true,false},{a[3].key,false,true}};
    CALL(invoke_token(ix,accounts,4,transfer,sizeof(transfer),&signer));
    h->sequence++;
    return SUCCESS;
}
