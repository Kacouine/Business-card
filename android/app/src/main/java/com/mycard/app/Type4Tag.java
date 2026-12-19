package com.mycard.app;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;

/** Answers a reader the way an NFC Forum Type 4 tag would. Plain Java, so it can be tested on a computer. */
final class Type4Tag {
    private static final byte[] OK = {(byte) 0x90, 0x00};
    private static final byte[] NOT_FOUND = {0x6A, (byte) 0x82};
    private static final byte[] BAD_OFFSET = {0x6B, 0x00};
    private static final byte[] UNSUPPORTED = {0x6D, 0x00};
    private static final byte[] APP_ID = {(byte) 0xD2, 0x76, 0x00, 0x00, (byte) 0x85, 0x01, 0x01};
    private static final int MAX_FILE = 0x7FFF;

    // Capability container: version 2.0, read 255 bytes at a time, one read-only NDEF file (E104).
    private static final byte[] CC = {
        0x00, 0x0F, 0x20, 0x00, (byte) 0xFF, 0x00, (byte) 0xFF,
        0x04, 0x06, (byte) 0xE1, 0x04, 0x7F, (byte) 0xFF, 0x00, (byte) 0xFF
    };

    private final byte[] ndefFile;
    private byte[] selected;
    private boolean appSelected;

    Type4Tag(byte[] message) {
        if (message.length > MAX_FILE - 2) message = new byte[0];
        ndefFile = new byte[message.length + 2];
        ndefFile[0] = (byte) (message.length >> 8);
        ndefFile[1] = (byte) message.length;
        System.arraycopy(message, 0, ndefFile, 2, message.length);
    }

    byte[] process(byte[] c) {
        if (c == null || c.length < 4) return UNSUPPORTED;
        if (c[0] == 0x00 && c[1] == (byte) 0xA4) return select(c);
        if (c[0] == 0x00 && c[1] == (byte) 0xB0) return read(c);
        return UNSUPPORTED;
    }

    private byte[] select(byte[] c) {
        if (c.length < 5 || c.length < 5 + (c[4] & 0xFF)) return NOT_FOUND;
        byte[] data = Arrays.copyOfRange(c, 5, 5 + (c[4] & 0xFF));
        if (c[2] == 0x04) { // by application id
            appSelected = Arrays.equals(data, APP_ID);
            selected = null;
            return appSelected ? OK : NOT_FOUND;
        }
        if (!appSelected || data.length != 2 || data[0] != (byte) 0xE1) return NOT_FOUND;
        if (data[1] == 0x03) selected = CC;
        else if (data[1] == 0x04) selected = ndefFile;
        else return NOT_FOUND;
        return OK;
    }

    private byte[] read(byte[] c) {
        if (selected == null) return NOT_FOUND;
        int offset = ((c[2] & 0xFF) << 8) | (c[3] & 0xFF);
        if (offset > selected.length) return BAD_OFFSET;
        int wanted = c.length > 4 ? c[4] & 0xFF : 0;
        if (wanted == 0) wanted = 256;
        int length = Math.min(wanted, selected.length - offset);
        byte[] out = Arrays.copyOfRange(selected, offset, offset + length + 2);
        out[length] = OK[0];
        out[length + 1] = OK[1];
        return out;
    }

    /** An NDEF message holding one web link. */
    static byte[] uriMessage(String url) {
        int prefix = 0;
        if (url.startsWith("https://")) { prefix = 4; url = url.substring(8); }
        else if (url.startsWith("http://")) { prefix = 3; url = url.substring(7); }
        byte[] rest = url.getBytes(StandardCharsets.UTF_8);
        byte[] payload = new byte[rest.length + 1];
        payload[0] = (byte) prefix;
        System.arraycopy(rest, 0, payload, 1, rest.length);
        return record(0x01, "U", payload);
    }

    /** An NDEF message holding one contact file. */
    static byte[] contactMessage(String vcard) {
        return record(0x02, "text/vcard", vcard.getBytes(StandardCharsets.UTF_8));
    }

    private static byte[] record(int typeFormat, String type, byte[] payload) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        boolean isShort = payload.length < 256;
        out.write(0xC0 | (isShort ? 0x10 : 0) | typeFormat); // first and last record
        out.write(type.length());
        if (!isShort) {
            out.write(payload.length >>> 24);
            out.write(payload.length >>> 16);
            out.write(payload.length >>> 8);
        }
        out.write(payload.length);
        byte[] name = type.getBytes(StandardCharsets.US_ASCII);
        out.write(name, 0, name.length);
        out.write(payload, 0, payload.length);
        return out.toByteArray();
    }
}
