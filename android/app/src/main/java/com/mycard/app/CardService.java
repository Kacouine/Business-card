package com.mycard.app;

import android.content.SharedPreferences;
import android.nfc.cardemulation.HostApduService;
import android.os.Bundle;

/** Runs when another phone touches this one, even if the app is closed. */
public class CardService extends HostApduService {
    private Type4Tag tag;

    @Override
    public byte[] processCommandApdu(byte[] command, Bundle extras) {
        if (tag == null) {
            SharedPreferences prefs = getSharedPreferences("share", MODE_PRIVATE);
            String value = prefs.getString("value", "");
            // Nothing saved yet: present an empty tag.
            byte[] message = value.isEmpty() ? new byte[0]
                    : "contact".equals(prefs.getString("mode", "link"))
                    ? Type4Tag.contactMessage(value)
                    : Type4Tag.uriMessage(value);
            tag = new Type4Tag(message);
        }
        return tag.process(command);
    }

    @Override
    public void onDeactivated(int reason) {
        tag = null;
    }
}
