"""Run the real SBF binary in LiteSVM. Requires solders 0.26 and Node 22+."""
import hashlib,json,os,struct,subprocess,sys
from pathlib import Path
from solders.litesvm import LiteSVM
from solders.keypair import Keypair
from solders.pubkey import Pubkey
from solders.instruction import Instruction,AccountMeta
from solders.transaction import Transaction
from solders.transaction_metadata import FailedTransactionMetadata
from solders.compute_budget import set_compute_unit_limit
from solders.system_program import create_account,CreateAccountParams
SVM=LiteSVM()
pid=Pubkey.new_unique()
token=Pubkey.from_string("TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb")
payer=Keypair()
SVM.airdrop(payer.pubkey(),4_000_000_000)
SVM.add_program(pid,Path(sys.argv[1]).read_bytes())
def sign(role, msg=None):
    args=[os.environ.get('NODE','node'),os.path.relpath(Path(__file__).with_name('sign.mjs')),role]
    if msg is not None: args.append(msg.hex())
    data=json.loads(subprocess.check_output(args))
    return bytes.fromhex(data['publicKey']),bytes.fromhex(data.get('signature',''))
def H(b):return hashlib.sha256(b).digest()
def meta(pub,signer=False,writable=False):return AccountMeta(pub,signer,writable)
def send(ixs,keys=(),reject=False):
    SVM.expire_blockhash()
    tx=Transaction.new_signed_with_payer([set_compute_unit_limit(1_400_000),*ixs],payer.pubkey(),[payer,*keys],SVM.latest_blockhash())
    result=SVM.send_transaction(tx)
    if isinstance(result,FailedTransactionMetadata):
        if reject:return
        raise AssertionError(str(result))
    assert not reject, 'invalid transaction accepted'
    return result.compute_units_consumed()
def alloc(key,space,owner):
    return create_account(CreateAccountParams(from_pubkey=payer.pubkey(),to_pubkey=key.pubkey(),lamports=SVM.minimum_balance_for_rent_exemption(space),space=space,owner=owner))
def ix(data,accounts):return Instruction(pid,data,accounts)
mint=Keypair()
class Holder:
    def __init__(self,role):
        self.state,self.vault=Keypair(),Keypair()
        self.pub=sign(role)[0]
        self.addr=Pubkey.find_program_address([b'vault',bytes(self.state.pubkey())],pid)[0]
    def accounts(self,new=False,launch=False):
        return [meta(self.state.pubkey(),new,True),meta(self.vault.pubkey(),new,True),meta(mint.pubkey(),launch,launch),meta(self.addr),meta(token)]
    def balance(self):
        return int.from_bytes(SVM.get_account(self.vault.pubkey()).data[64:72],'little')
sender,recipient=Holder('source'),Holder('destination')
agent=sign('agent')[0]
for h in [sender,recipient]:
    launch=h==sender
    allocs=[alloc(h.state,144,pid),alloc(h.vault,165,token)]
    keys=[h.state,h.vault]
    data=bytes([10 if launch else 11])+H(h.pub)
    accounts=h.accounts(True,launch)
    if launch:
        allocs.append(alloc(mint,82,token));keys.append(mint)
        data+=H(agent)+struct.pack('<QB',1000,0)
    else:accounts.append(meta(sender.state.pubkey()))
    send([*allocs,ix(data,accounts)],keys)
assert (sender.balance(),recipient.balance())==(1000,0)
assert SVM.get_account(mint.pubkey()).data[:4]==bytes(4)
print('fixed supply minted and agent key bound',flush=True)
fields=struct.pack('<QQ',0,25)
message=H(b'q2/nonce.transfer.v1'+bytes(pid)+bytes(mint.pubkey())+bytes(sender.state.pubkey())+bytes(recipient.state.pubkey())+fields)
def proof_for(role,tamper=False):
    pub,sig=sign(role,message)
    if tamper:sig=bytes([sig[0]^1])+sig[1:]
    proof=Keypair()
    auth=[meta(proof.pubkey(),True,True),meta(payer.pubkey(),True)]
    send([alloc(proof,32768,pid),ix(b'\x00'+message,auth)],[proof])
    auth[0]=meta(proof.pubkey(),False,True)
    blob=pub+sig
    for offset in range(0,len(blob),800):
        send([ix(b'\x01'+struct.pack('<H',offset)+blob[offset:offset+800],auth)])
    costs=[send([ix(b'\x02',auth[:1])])]
    for i in range(6):costs.append(send([ix(b'\x03',auth[:1])],reject=tamper and i==5))
    if not tamper:print('verification CU by step',costs,flush=True)
    return proof
def transfer(proof,amount,reject):
    accounts=sender.accounts()+[meta(proof.pubkey()),meta(recipient.state.pubkey()),meta(recipient.vault.pubkey(),False,True)]
    send([ix(b'\x0c'+struct.pack('<QQ',0,amount),accounts)],reject=reject)
# A verified receipt cannot authorize a different recipient, key, or mint.
bad=proof_for('source',True)
transfer(bad,25,True)
wrong=proof_for('agent')
transfer(wrong,25,True)
proof=proof_for('source')
transfer(proof,26,True)
assert sender.balance()==1000
transfer(proof,25,False)
transfer(proof,25,True)
assert (sender.balance(),recipient.balance())==(975,25)
direct=Instruction(token,b'\x0c'+struct.pack('<QB',1,0),[meta(sender.vault.pubkey(),False,True),meta(mint.pubkey()),meta(recipient.vault.pubkey(),False,True),meta(payer.pubkey(),True)])
send([direct],reject=True)
# Ordinary wallet authority cannot approve a delegate, burn, or increase supply.
for opcode,accounts in [
    (4,[meta(sender.vault.pubkey(),False,True),meta(recipient.state.pubkey()),meta(payer.pubkey(),True)]),
    (8,[meta(sender.vault.pubkey(),False,True),meta(mint.pubkey(),False,True),meta(payer.pubkey(),True)]),
    (7,[meta(mint.pubkey(),False,True),meta(recipient.vault.pubkey(),False,True),meta(payer.pubkey(),True)])]:
    send([Instruction(token,bytes([opcode])+struct.pack('<Q',1),accounts)],reject=True)
accounts=sender.accounts()+[meta(proof.pubkey()),meta(sender.state.pubkey()),meta(sender.vault.pubkey(),False,True)]
send([ix(bytes([12])+struct.pack('<QQ',1,25),accounts)],reject=True)
refund_before=SVM.get_balance(payer.pubkey())
send([ix(bytes([4]),[meta(proof.pubkey(),False,True),meta(payer.pubkey(),True,True)])])
assert SVM.get_balance(payer.pubkey())>refund_before
assert (sender.balance(),recipient.balance())==(975,25)
print('PASS blocked delegate, burn, mint, self transfer; proof rent refunded')
print('PASS signed transfer, altered amount, damaged signature, agent key, nonce replay, direct wallet transfer',flush=True)
