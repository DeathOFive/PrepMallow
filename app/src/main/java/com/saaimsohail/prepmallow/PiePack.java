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
    private volatile String state = "missing";
    private volatile String message = "";
    private void publish(String next, String detail) {
        message = detail;
        state = next;
        sink.send("", "state", detail);
    }
    PiePack(File dir,Sink sink){
        this.sink=sink;
        file=new File(dir,"pie-smol-135m-q8.gguf");
        temp=new File(dir,"pie-"+java.util.UUID.randomUUID()+".part");
        File[] leftovers=dir.listFiles((d,name)->name.startsWith("pie-")&&name.endsWith(".part"));
        if(leftovers!=null)for(File f:leftovers)if(System.currentTimeMillis()-f.lastModified()>3600000)f.delete();
        if (file.isFile()) {
            state = "checking";
            worker.execute(this::checkInstalled);
        }
    }
    String state() { return state; }
    String message() { return message; }

    private void checkInstalled() {
        try (InputStream input = new BufferedInputStream(new FileInputStream(file))) {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] buffer = new byte[65536];
            for (int n; (n = input.read(buffer)) != -1;) {
                if (Thread.currentThread().isInterrupted()) return;
                digest.update(buffer, 0, n);
            }
            verify(digest.digest());
            cached = new PieModel(file);
            publish("ready", "");
        } catch (OutOfMemoryError error) {
            publish("error", "Close other apps, then retry setup.");
        } catch (Exception error) {
            if (!Thread.currentThread().isInterrupted())
                publish("error", "Your installed model could not be verified. Download a fresh copy.");
        }
    }
    void stop(){epoch.incrementAndGet();}
    void forget(){
        if (!"ready".equals(state) || worker.isShutdown()) return;
        stop();
        try {
            worker.execute(()->{PieModel model=cached; if(model!=null)model.forget();});
        } catch(RejectedExecutionException closing) { /* Activity has already closed. */ }
    }
    void close(){stop();worker.shutdownNow();cached=null;}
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
                            message = shown+" / 145 MB";
                            sink.send("","download",message);
                        }
                    }
                    out.getFD().sync();
                }
                publish("busy", "Verifying model…");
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
        if (!state.equals("missing") && !state.equals("error")) return;
        int task = epoch.incrementAndGet();
        publish("busy", "Connecting…");
        worker.execute(() -> {
            try {
                transfer(task);
                if (!stopped(task)) publish("ready", "");
            } catch (Exception | OutOfMemoryError failure) {
                if (!stopped(task))
                    publish("error", "Setup could not finish. Check your connection and allow 180 MB of free space, then retry.");
            } finally {
                temp.delete();
            }
        });
    }
    void ask(String id,String question,String facts,String[][] history){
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
            }catch(InterruptedException cancelled){
                // User cancellation or the deadline leaves the loaded model usable.
                if(!stopped(task))sink.send(id,"error","That took too long. Try a shorter question.");
            }catch(Exception|OutOfMemoryError|LinkageError e){
                cached=null;
                if(!stopped(task))sink.send(id,"error","PIE couldn’t answer. Try again.");
            }
        });
    }
}
