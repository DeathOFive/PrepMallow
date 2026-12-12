# Synthetic GGUF. The newline embedding activates a single nonzero channel.
# A separate projection emits "!" and then EOS. No downloaded data.
import struct,sys
f=open(sys.argv[1],'wb')
def pack(fmt,*v):f.write(struct.pack('<'+fmt,*v))
def string(s):
 b=s.encode();pack('Q',len(b));f.write(b)
def array(key,terms):
 string('tokenizer.ggml.'+key);pack('IIQ',9,8,len(terms))
 for term in terms:string(term)
D,K,F,V=576,192,1536,49152
weights=[('token_embd',D,V),('output',D,V),('output_norm',D,1)]
for i in range(30):
 for name,c,r in [('attn_norm',D,1),('attn_q',D,D),('attn_k',D,K),('attn_v',D,K),('attn_output',D,D),('ffn_norm',D,1),('ffn_up',D,F),('ffn_gate',D,F),('ffn_down',F,D)]:
  weights.append(('blk.%s.%s'%(i,name),c,r))
pack('4sIQQ',b'GGUF',3,len(weights),2)
tokens=['<|endoftext|>','<|im_start|>','<|im_end|>']+[chr(i) for i in range(33,127)]+['Ġ','Ċ','ab']
array('tokens',tokens+['unused']*(V-len(tokens)))
array('merges',['a b'])
off=0;offsets={}
for name,c,r in weights:
 string(name+'.weight')
 if r==1:pack('IQIQ',1,c,0,off)
 else:pack('IQQIQ',2,c,r,8,off)
 offsets[name]=off
 off+=4*c if r==1 else 34*c*r//32
base=(f.tell()+31)&~31;f.truncate(base+off)
for name,c,r in weights:
 if r==1:
  f.seek(base+offsets[name]);f.write(struct.pack('<f',1)*c)
for name,token,channel in [('token_embd','Ċ',0),('token_embd','!',1),('output','!',0),('output','<|im_end|>',1)]:
 f.seek(base+offsets[name]+tokens.index(token)*34*D//32);pack('e',1);f.seek(channel,1);pack('b',1)
