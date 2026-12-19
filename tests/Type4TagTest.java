package com.mycard.app;

import java.io.ByteArrayOutputStream;
import java.util.Arrays;

/** Reads the tag the way a phone does. Run: javac -d out <Type4Tag.java> <this file>; java -ea -cp out com.mycard.app.Type4TagTest */
public class Type4TagTest {
    public static void main(String[] args) {
        check(Type4Tag.uriMessage("https://example.com/#abc"));
        StringBuilder longUrl = new StringBuilder("https://example.com/#");
        for (int i = 0; i < 900; i++) longUrl.append('a');
        check(Type4Tag.uriMessage(longUrl.toString()));
        check(Type4Tag.contactMessage("BEGIN:VCARD\r\nEND:VCARD\r\n"));
        System.out.println("Type4Tag OK");
    }

    static void check(byte[] message) {
        Type4Tag tag = new Type4Tag(message);
        ok(tag.process(hex("00A4040007D276000085010100")));
        ok(tag.process(hex("00A4000C02E103")));
        ok(tag.process(hex("00B000000F")));
        ok(tag.process(hex("00A4000C02E104")));
        byte[] head = ok(tag.process(hex("00B0000002")));
        int length = ((head[0] & 0xFF) << 8) | (head[1] & 0xFF);
        ByteArrayOutputStream read = new ByteArrayOutputStream();
        while (read.size() < length) {
            int at = read.size() + 2;
            byte[] part = ok(tag.process(new byte[] {0, (byte) 0xB0, (byte) (at >> 8), (byte) at, (byte) 0xFF}));
            read.write(part, 0, part.length);
        }
        if (!Arrays.equals(read.toByteArray(), message)) throw new AssertionError("message differs");
    }

    static byte[] ok(byte[] r) {
        if (r[r.length - 2] != (byte) 0x90 || r[r.length - 1] != 0) throw new AssertionError("bad status");
        return Arrays.copyOf(r, r.length - 2);
    }

    static byte[] hex(String s) {
        byte[] b = new byte[s.length() / 2];
        for (int i = 0; i < b.length; i++) b[i] = (byte) Integer.parseInt(s.substring(i * 2, i * 2 + 2), 16);
        return b;
    }
}
