package com.saaimsohail.prepmallow;
import java.io.*;
import java.util.*;
class Check {
    public static void main(String[] args)throws Exception{
        try{PiePack.verify(new byte[32]);throw new AssertionError();}catch(IOException expected){}
        PieModel m=new PieModel(new File(args[0]));
        List<Integer> tokens=new ArrayList<>();
        m.encode(tokens,"ab");
        if(tokens.size()!=1)throw new AssertionError();
        if(PieModel.half((short)0xbc00)!=-1)throw new AssertionError();
        String[][] turns = {{"AA", "BB"}, {"CC", "DD"}};
        List<Integer> ids = m.prompt("last", "PDF; ".repeat(48), turns);
        if (ids.size() > PieModel.MAX - 72) throw new AssertionError("Prompt overflow");
        for (String turn : new String[]{"AA","BB","CC","DD","last"}) {
            List<Integer> expected = new ArrayList<>();
            m.encode(expected, turn);
            if (Collections.indexOfSubList(ids,expected) < 0) throw new AssertionError("Missing "+turn);
        }
        for (String mode : new String[]{"FILE_EXCERPT ", "POLL_REQUEST "}) {
            List<Integer> test = m.prompt("last", mode + "orchid ".repeat(90), turns);
            List<Integer> expected = new ArrayList<>();
            m.encode(expected, "orchid");
            if (test.size() > PieModel.MAX - 72 || Collections.indexOfSubList(test,expected)<0)
                throw new AssertionError("Context missing for "+mode);
        }
        File directory = java.nio.file.Files.createTempDirectory("pie-corrupt").toFile();
        File invalid = new File(directory, "pie-smol-135m-q8.gguf");
        java.nio.file.Files.write(invalid.toPath(), new byte[]{1,2,3});
        java.util.concurrent.CountDownLatch verified = new java.util.concurrent.CountDownLatch(1);
        PiePack pack = new PiePack(directory,(id,type,text)->verified.countDown());
        try {
            if (!verified.await(5, java.util.concurrent.TimeUnit.SECONDS) || !"error".equals(pack.state()))
                throw new AssertionError("Corrupt install bypassed setup");
        } finally { pack.close(); invalid.delete(); directory.delete(); }
        try{m.answer("a","b",new String[0][2],()->true,s->{});throw new AssertionError();}
        catch(InterruptedException expected){}
        String out=m.answer("a","b",new String[0][2],()->false,System.out::println);
        if(!"!".equals(out))throw new AssertionError(out);
        if (m.reusedTokens!=0) throw new AssertionError("Cold run used stale context");
        int length=m.prompt("a","b",new String[0][2]).size();
        String repeat=m.answer("a","b",new String[0][2],()->false,s->{});
        if(!out.equals(repeat)||m.reusedTokens!=length-1)throw new AssertionError("Repeat cache");
        int[] steps={0};
        try{m.answer("xyz","b",new String[0][2],()->++steps[0]>7,s->{});throw new AssertionError();}
        catch(InterruptedException expected){}
        String resumed=m.answer("a","b",new String[0][2],()->false,s->{});
        if(!out.equals(resumed)||m.reusedTokens<=0||m.reusedTokens>=length-1)throw new AssertionError("Cancel cache");
        m.forget();
        steps[0]=0;
        try{m.answer("a","b",new String[0][2],()->++steps[0]>3,s->{});throw new AssertionError();}
        catch(InterruptedException expected){}
        if(m.reusedTokens!=0)throw new AssertionError("Forgotten prompt reused");
        System.out.println("PASS repeat, divergent prefix, mid-layer cancellation, cache reset");
        System.out.println("PASS synthetic GGUF, BPE, turn roles, context budget, corrupt install, cancellation, generation, EOS");
    }
}
