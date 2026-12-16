// SPDX-License-Identifier: GPL-3.0-only
package com.saaimsohail.prepmallow;
import java.io.*;
import java.security.MessageDigest;

/** One cold-start turn through the exact, hash-checked GGUF on a desktop JVM. */
public final class ReviewAnswer {
    public static void main(String[] args) throws Exception {
        File model=new File(args[0]);
        MessageDigest hash=MessageDigest.getInstance("SHA-256");
        try(InputStream in=new BufferedInputStream(new FileInputStream(model))) {
            byte[] block=new byte[65536];
            for(int n;(n=in.read(block))!=-1;)hash.update(block,0,n);
        }
        PiePack.verify(hash.digest());
        PieModel runner=new PieModel(model);
        System.out.print(runner.answer(args[1],args[2],new String[0][2],()->false,part->{}));
    }
}
