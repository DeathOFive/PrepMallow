package com.saaimsohail.prepmallow;
import java.io.File;
public final class Timing {
 public static void main(String[] args)throws Exception{
  PieModel m=new PieModel(new File(args[0]));
  String facts="FILE_EXCERPT The date is Friday.";
  String[] prompts={"What day?","What day is it?"};
  String[][][] histories={new String[0][2],new String[][]{{"What day?","!"}}};
  for(int i=0;i<2;i++){
   long start=System.nanoTime();
   String text=m.answer(prompts[i],facts,histories[i],()->false,p->{});
   long elapsed=(System.nanoTime()-start)/1000000;
   if(!text.equals("!"))throw new AssertionError(text);
   int reused=0;
   try{reused=PieModel.class.getDeclaredField("reusedTokens").getInt(m);}catch(NoSuchFieldException oldModel){}
   System.out.printf("%s  %d prompt tokens, %d reused, %d ms%n",prompts[i],m.prompt(prompts[i],facts,histories[i]).size(),reused,elapsed);
  }
 }
}
