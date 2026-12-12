// SPDX-License-Identifier: GPL-3.0-only
package com.saaimsohail.prepmallow;

import java.io.*;
import java.nio.*;
import java.nio.channels.FileChannel;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.regex.*;
import java.util.function.*;

// Only the pinned SmolLM2 135M Instruct Q8_0 artifact. No arbitrary model imports.
final class PieModel {
    static final int D=576, K=192, F=1536, L=30, V=49152, MAX=320;
    static final ByteOrder LE=ByteOrder.LITTLE_ENDIAN;
    static final boolean NEON;
    static {
        boolean ok=false;
        try { System.loadLibrary("pie"); ok=true; } catch(UnsatisfiedLinkError ignored){}
        NEON=ok;
    }
    private static native boolean rows(ByteBuffer weights,ByteBuffer in,ByteBuffer out,int offset,int blocks,int count);
    private final ByteBuffer data;
    private final ByteBuffer input=ByteBuffer.allocateDirect(36*F/32).order(LE);
    private final ByteBuffer output=ByteBuffer.allocateDirect(4*V).order(LE);
    private final FloatBuffer result=output.asFloatBuffer();
    private final Map<String,Integer> vocab=new HashMap<>(),merges=new HashMap<>();
    private final String[] tokens=new String[V];
    private final char[] enc=new char[256];
    private final int[] dec=new int[512];
    private final Map<String,int[]> tensors=new HashMap<>();
    private final int[][] blocks=new int[L][9];
    private final float[] x=new float[D],n=new float[D],q=new float[D],a=new float[D],
        k=new float[K],v=new float[K],up=new float[F],gate=new float[F],
        scores=new float[MAX],logits=new float[V],cos=new float[32],sin=new float[32];
    private final float[][] keys=new float[L][MAX*K],values=new float[L][MAX*K];
    private int base,embed,head,finalNorm;
    private static final Pattern PIECES=Pattern.compile("'(?:s|t|re|ve|m|ll|d)| ?\\p{L}+| ?\\p{N}+| ?[^\\s\\p{L}\\p{N}]+|\\s+(?!\\S)|\\s+");
    private static void check(boolean valid) throws IOException {
        if(!valid)throw new IOException("Unsupported Pie model");
    }
    private int count(int max)throws IOException{
        long size=data.getLong(); check(size>=0&&size<=max);return (int)size;
    }
    private String string() throws IOException {
        byte[] bytes=new byte[count(1<<20)];data.get(bytes);
        return new String(bytes,StandardCharsets.UTF_8);
    }
    private void metadata(String name,int type)throws IOException{
        if(type==8){string();return;}
        if(type==9){
            int item=data.getInt(),len=count(200000);
            if(name.equals("tokenizer.ggml.tokens")){
                check(len==V&&item==8);
                for(int i=0;i<len;i++){tokens[i]=string();vocab.put(tokens[i],i);}
            }else if(name.equals("tokenizer.ggml.merges")){
                check(item==8);
                for(int i=0;i<len;i++)merges.put(string(),i);
            }else{
                check(item!=9);for(int i=0;i<len;i++)metadata("",item);
            }
            return;
        }
        check(type>=0&&type<=12);
        data.position(data.position()+new int[]{1,1,2,2,4,4,4,1,0,0,8,8,8}[type]);
    }
    private int weight(String name,int cols,int rows)throws IOException{
        int[] t=tensors.get(name+".weight");
        check(t!=null&&t[0]==cols&&t[1]==rows&&t[2]==(rows==1?0:8));
        long end=(long)base+t[3]+(rows==1?4L*cols:34L*cols/32*rows);
        check(end<=data.limit());return base+t[3];
    }
    PieModel(File file)throws IOException{
        try(RandomAccessFile f=new RandomAccessFile(file,"r")){
            data=f.getChannel().map(FileChannel.MapMode.READ_ONLY,0,f.length()).order(LE);
        }
        check(data.getInt()==0x46554747&&data.getInt()==3);
        int nt=count(500),nm=count(500);
        for(int i=0;i<nm;i++)metadata(string(),data.getInt());
        check("<|im_start|>".equals(tokens[1])&&"<|im_end|>".equals(tokens[2])&&!merges.isEmpty());
        for(int i=0,j=256;i<256;i++){
            enc[i]=(char)((i>=33&&i<=126||i>=161&&i<=172||i>=174)?i:j++);
            dec[enc[i]]=i;
        }
        for(int i=0;i<nt;i++){
            String name=string();int dims=data.getInt();check(dims==1||dims==2);
            int c=count(V),r=dims==1?1:count(V);
            tensors.put(name,new int[]{c,r,data.getInt(),count(data.limit())});
        }
        base=(data.position()+31)&~31;
        embed=weight("token_embd",D,V);
        head=tensors.containsKey("output.weight")?weight("output",D,V):embed;
        finalNorm=weight("output_norm",D,1);
        for(int i=0;i<L;i++){
            String p="blk."+i+".";
            blocks[i]=new int[]{weight(p+"attn_norm",D,1),weight(p+"attn_q",D,D),
                weight(p+"attn_k",D,K),weight(p+"attn_v",D,K),weight(p+"attn_output",D,D),
                weight(p+"ffn_norm",D,1),weight(p+"ffn_up",D,F),weight(p+"ffn_gate",D,F),
                weight(p+"ffn_down",F,D)};
        }
    }
    void encode(List<Integer> out,String text){
        Matcher m=PIECES.matcher(text);
        while(m.find()){
            List<String> atoms=new ArrayList<>();
            for(byte b:m.group().getBytes(StandardCharsets.UTF_8))atoms.add(String.valueOf(enc[b&255]));
            while(atoms.size()>1){
                int best=Integer.MAX_VALUE,index=-1;
                for(int i=0;i<atoms.size()-1;i++){
                    Integer rank=merges.get(atoms.get(i)+" "+atoms.get(i+1));
                    if(rank!=null&&rank<best){best=rank;index=i;}
                }
                if(index<0)break;
                atoms.set(index,atoms.get(index)+atoms.remove(index+1));
            }
            for(String atom:atoms)out.add(Objects.requireNonNull(vocab.get(atom)));
        }
    }
    static float half(int h){
        int exp=h>>10&31,frac=h&1023;
        float val=exp==0?frac*0x1p-24f:Float.intBitsToFloat(((exp+112)<<23)|(frac<<13));
        return h<0?-val:val;
    }
    private void mul(int offset,float[] src,float[] dest){
        int groups=src.length/32;
        input.clear();
        for(int b=0;b<src.length;b+=32){
            float max=0;
            for(int i=b;i<b+32;i++)max=Math.max(max,Math.abs(src[i]));
            float scale=max/127,inv=max>0?127/max:0;
            input.putFloat(scale);
            for(int i=b;i<b+32;i++)input.put((byte)Math.round(src[i]*inv));
        }
        if(NEON&&rows(data,input,output,offset,groups,dest.length)){
            result.position(0);result.get(dest);return;
        }
        // Portable reference for host tests.
        for(int i=0;i<dest.length;i++){
            float value=0;
            for(int j=0;j<groups;j++,offset+=34){
                int dot=0;
                for(int z=0;z<32;z++)dot+=data.get(offset+2+z)*input.get(j*36+4+z);
                value+=half(data.getShort(offset))*input.getFloat(j*36)*dot;
            }
            dest[i]=value;
        }
    }
    private void norm(int offset){
        float sum=0;
        for(float f:x)sum+=f*f;
        float scale=(float)(1/Math.sqrt(sum/D+1e-5));
        for(int j=0;j<D;j++)n[j]=x[j]*scale*data.getFloat(offset+4*j);
    }
    private void rotate(float[] vec){
        // GGUF Llama weights already permute the split halves into adjacent pairs.
        for(int j=0;j<vec.length;j+=2){
            float u=vec[j],w=vec[j+1];int i=(j/2)%32;
            vec[j]=u*cos[i]-w*sin[i];vec[j+1]=w*cos[i]+u*sin[i];
        }
    }
    private void attention(int layer,int pos){
        rotate(q);rotate(k);
        float[] ks=keys[layer],vs=values[layer];
        System.arraycopy(k,0,ks,pos*K,K);System.arraycopy(v,0,vs,pos*K,K);
        Arrays.fill(a,0);
        for(int h=0;h<9;h++){
            int start=h*64,kv=h/3*64;float max=-Float.MAX_VALUE,sum=0;
            for(int t=0;t<=pos;t++){
                float dot=0;int idx=kv+t*K;
                for(int j=0;j<64;j++)dot+=q[start+j]*ks[idx+j];
                scores[t]=dot/8;max=Math.max(max,scores[t]);
            }
            for(int t=0;t<=pos;t++)sum+=scores[t]=(float)Math.exp(scores[t]-max);
            for(int t=0;t<=pos;t++){
                float p=scores[t]/sum;int idx=kv+t*K;
                for(int j=0;j<64;j++)a[start+j]+=p*vs[idx+j];
            }
        }
    }
    private void step(int token,int pos,BooleanSupplier cancel)throws InterruptedException{
        int off=embed+token*(D/32)*34;
        for(int i=0;i<D;i+=32,off+=34){
            float scale=half(data.getShort(off));
            for(int j=0;j<32;j++)x[i+j]=scale*data.get(off+2+j);
        }
        for(int j=0;j<32;j++){
            double angle=pos/Math.pow(100000,j/32.0);
            cos[j]=(float)Math.cos(angle);sin[j]=(float)Math.sin(angle);
        }
        for(int l=0;l<L;l++){
            if(cancel.getAsBoolean())throw new InterruptedException();
            int[] w=blocks[l];
            norm(w[0]);mul(w[1],n,q);mul(w[2],n,k);mul(w[3],n,v);
            attention(l,pos);mul(w[4],a,n);
            for(int i=0;i<D;i++)x[i]+=n[i];
            norm(w[5]);mul(w[6],n,up);mul(w[7],n,gate);
            for(int i=0;i<F;i++)gate[i]*=up[i]/(1+(float)Math.exp(-gate[i]));
            mul(w[8],gate,n);
            for(int i=0;i<D;i++)x[i]+=n[i];
        }
    }
    private void chat(List<Integer> ids,String role,String text){
        ids.add(1);encode(ids,role+"\n"+text);ids.add(2);encode(ids,"\n");
    }
    String answer(String question,String facts,String history,BooleanSupplier cancel,Consumer<String> progress)throws Exception{
        List<Integer> ids=new ArrayList<>();
        chat(ids,"system","You are Pie. Answer briefly using these PrepMallow instructions: "+facts);
        chat(ids,"user",history+question);ids.add(1);encode(ids,"assistant\n");
        if(ids.size()>MAX-72){
            if(!history.isEmpty())return answer(question,facts,"",cancel,progress);
            if(facts.length()>150)return answer(question,facts.substring(0,150),"",cancel,progress);
            throw new IOException("Shorten your question");
        }
        int pos=0;
        for(int id:ids){
            step(id,pos++,cancel);
            if(pos%12==0)progress.accept("Reading question · "+(100*pos/ids.size())+"%");
        }
        ByteArrayOutputStream bytes=new ByteArrayOutputStream();
        int[] recent=new int[72];
        for(int i=0;i<recent.length;i++){
            norm(finalNorm);mul(head,n,logits);
            for(int j=Math.max(0,i-24);j<i;j++)logits[recent[j]]-=0.35f;
            int id=0;
            for(int j=1;j<V;j++)if(logits[j]>logits[id])id=j;
            if(id<=2||tokens[id].startsWith("<|"))break;
            recent[i]=id;
            String piece=tokens[id];
            for(int j=0;j<piece.length();j++)bytes.write(dec[piece.charAt(j)]);
            if(i%3==0)progress.accept(bytes.toString("UTF-8"));
            if(i>=7&&id==recent[i-2]&&id==recent[i-4]&&recent[i-1]==recent[i-3]&&recent[i-1]==recent[i-5])break;
            step(id,pos++,cancel);
        }
        return bytes.toString("UTF-8").trim();
    }
}
