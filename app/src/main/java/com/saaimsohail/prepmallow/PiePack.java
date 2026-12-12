// SPDX-License-Identifier: GPL-3.0-only
package com.saaimsohail.prepmallow;

import java.io.*;
import java.net.*;
import javax.net.ssl.HttpsURLConnection;
import java.security.MessageDigest;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.Locale;

final class PiePack {
    static final String URL_PATH="https://huggingface.co/bartowski/SmolLM2-135M-Instruct-GGUF/resolve/main/SmolLM2-135M-Instruct-Q8_0.gguf";
    static final String SHA="5a1395716f7913741cc51d98581b9b1228d80987a9f7d3664106742eb06bba83";
    interface Sink {void send(String id,String event,String text);}
    private final Sink sink;
    private final File file,temp;
    private final AtomicInteger epoch=new AtomicInteger();
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private volatile PieModel cached;
    private volatile boolean downloading;
    PiePack(File dir,Sink sink){
        this.sink=sink;
        file=new File(dir,"pie-smol-135m-q8.gguf");
        temp=new File(dir,"pie-"+java.util.UUID.randomUUID()+".part");
        File[] leftovers=dir.listFiles((d,name)->name.startsWith("pie-")&&name.endsWith(".part"));
        if(leftovers!=null)for(File f:leftovers)if(System.currentTimeMillis()-f.lastModified()>3600000)f.delete();
    }
    String state(){return downloading?"busy":file.isFile()?"ready":"missing";}
    void stop(){epoch.incrementAndGet();cached=null;}
    void close(){stop();worker.shutdownNow();}
    void remove(){
        stop();
        worker.execute(()->{
            boolean ok=!file.exists()||file.delete();
            sink.send("","state",ok?"Pack removed":"Could not remove the pack");
        });
    }
    private boolean stopped(int task){return task!=epoch.get()||Thread.currentThread().isInterrupted();}
    static void verify(byte[] digest)throws IOException{
        StringBuilder s=new StringBuilder();
        for(byte b:digest)s.append(String.format(Locale.ROOT,"%02x",b&255));
        if(!SHA.contentEquals(s))throw new IOException("Model checksum failed");
    }
    private void transfer(int task)throws Exception{
        if(file.getParentFile().getUsableSpace()<180000000L)throw new IOException("Storage");
        URI url=new URI(URL_PATH);
        for(int hop=0;hop<6;hop++){
            if(stopped(task))throw new InterruptedException();
            if(!"https".equals(url.getScheme())||url.getHost()==null)throw new IOException();
            HttpsURLConnection c=(HttpsURLConnection)url.toURL().openConnection();
            try{
                c.setInstanceFollowRedirects(false);c.setUseCaches(false);
                c.setConnectTimeout(12000);c.setReadTimeout(25000);
                c.setRequestProperty("Accept-Encoding","identity");
                int code=c.getResponseCode();
                if(code>=300&&code<400){url=url.resolve(c.getHeaderField("Location"));continue;}
                if(code!=200)throw new IOException();
                MessageDigest hash=MessageDigest.getInstance("SHA-256");
                try(InputStream in=c.getInputStream();FileOutputStream out=new FileOutputStream(temp)){
                    byte[] buf=new byte[65536];int n,total=0,shown=-1;
                    while((n=in.read(buf))!=-1){
                        if(stopped(task))throw new InterruptedException();
                        total+=n;if(total>155000000)throw new IOException();
                        hash.update(buf,0,n);out.write(buf,0,n);
                        if(total/1000000!=shown){
                            shown=total/1000000;
                            sink.send("","download",shown+" / 145 MB");
                        }
                    }
                    out.getFD().sync();
                }
                verify(hash.digest());
                if(stopped(task))throw new InterruptedException();
                PieModel parsed=new PieModel(temp);
                if(stopped(task))throw new InterruptedException();
                if(!temp.renameTo(file))throw new IOException();
                cached=parsed;
                return;
            }finally{c.disconnect();}
        }
        throw new IOException();
    }
    synchronized void download(){
        if(downloading||file.exists())return;
        downloading=true;int task=epoch.incrementAndGet();
        worker.execute(()->{
            String status="Ready for offline chat";
            try{transfer(task);}
            catch(Exception|OutOfMemoryError e){status=stopped(task)?"Download cancelled":"Pack unavailable. Check connection and 180 MB free storage, then retry.";}
            finally{temp.delete();downloading=false;sink.send("","state",status);}
        });
    }
    void ask(String id,String question,String facts,String history){
        int task=epoch.incrementAndGet();
        worker.execute(()->{
            try{
                if(stopped(task))return;
                PieModel m=cached;
                if(m==null){m=new PieModel(file);if(stopped(task))return;cached=m;}
                long deadline=System.nanoTime()+120000000000L;
                String text=m.answer(question,facts,history,()->stopped(task)||System.nanoTime()>deadline,
                    part->{if(!stopped(task))sink.send(id,"partial",part);});
                if(!stopped(task))sink.send(id,text.isEmpty()?"error":"done",text);
            }catch(Exception|OutOfMemoryError|LinkageError e){
                cached=null;
                if(!stopped(task))sink.send(id,"error","Local generation unavailable");
            }
        });
    }
}
