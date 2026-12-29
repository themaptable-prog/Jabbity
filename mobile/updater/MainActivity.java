package com.themaptable.jabbity;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(Bundle savedInstanceState) {
        JabbityJob.starting();
        registerPlugin(JabbitySession.class);
        registerPlugin(JabbityUpdate.class);
        registerPlugin(JabbityWidgets.class);
        super.onCreate(savedInstanceState);
        if(getBridge()!=null) JabbityJob.current=getBridge().getWebView();
    }
    @Override public void onDestroy(){
        if(getBridge()!=null && JabbityJob.current==getBridge().getWebView()){
            JabbityJob.starting();
            JabbityJob.current=null;
        }
        super.onDestroy();
    }
}
