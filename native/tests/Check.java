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
        try{m.answer("a","b","",()->true,s->{});throw new AssertionError();}
        catch(InterruptedException expected){}
        String out=m.answer("a","b","",()->false,System.out::println);
        if(!"!".equals(out))throw new AssertionError(out);
        System.out.println("PASS synthetic GGUF, BPE, cancellation, generation, EOS");
    }
}
