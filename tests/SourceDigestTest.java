package com.shilue.app;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.security.MessageDigest;
import java.util.HexFormat;

/** Standalone JDK 17 test. Only generated in-memory data is used. */
public final class SourceDigestTest {
    public static void main(String[] args) throws Exception {
        byte[] bytes = new byte[131073];
        for (int i = 0; i < bytes.length; i++) bytes[i] = (byte) i;
        String hash = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
        if (!SourceDigest.matches(new ByteArrayInputStream(bytes), hash)) throw new AssertionError("copy");
        bytes[bytes.length - 1]++;
        if (SourceDigest.matches(new ByteArrayInputStream(bytes), hash)) throw new AssertionError("changed");
        if (SourceDigest.matches(InputStream.nullInputStream(), hash)) throw new AssertionError("empty");
        try {
            SourceDigest.matches(new InputStream() {
                public int read() throws IOException { throw new IOException("unavailable"); }
            }, hash);
            throw new AssertionError("read failure");
        } catch (IOException expected) {
            // A failed read must stop the caller before it can request deletion.
        }
        System.out.println("PASS source verification: exact copy, changed bytes, empty file, read failure");
    }
}
