package com.themaptable.jabbity;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(Bundle savedInstanceState) {
        registerPlugin(JabbityUpdate.class);
        registerPlugin(JabbityWidgets.class);
        super.onCreate(savedInstanceState);
    }
}
