package com.shilue.app;

import java.io.IOException;
import java.io.InputStream;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;

final class SourceDigest {
    private static final int MAX_BYTES = 40 * 1024 * 1024;

    static boolean matches(InputStream input, String expected) throws IOException {
        return expected != null && expected.equals(read(input));
    }

    static String read(InputStream input) throws IOException {
        MessageDigest digest;
        try {
            digest = MessageDigest.getInstance("SHA-256");
        } catch (NoSuchAlgorithmException unavailable) {
            return null;
        }
        byte[] buffer = new byte[64 * 1024];
        int size = 0;
        for (int n; (n = input.read(buffer)) != -1; ) {
            size += n;
            if (n <= 0 || size > MAX_BYTES || Thread.currentThread().isInterrupted()) return null;
            digest.update(buffer, 0, n);
        }
        if (size == 0) return null;
        StringBuilder hex = new StringBuilder(64);
        for (byte value : digest.digest()) {
            hex.append(Character.forDigit((value >>> 4) & 15, 16));
            hex.append(Character.forDigit(value & 15, 16));
        }
        return hex.toString();
    }
}
