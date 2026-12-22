package com.themaptable.jabbity;

import android.content.Intent;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONObject;

@CapacitorPlugin(name="JabbityWidgets")
public class JabbityWidgets extends Plugin {
    @PluginMethod public void publish(PluginCall call) {
        try {
            String text=call.getString("snapshot");
            if(text==null || text.length()>3000000) throw new IllegalArgumentException("Invalid widget snapshot");
            JSONObject data=new JSONObject(text);
            if(data.optInt("schema")!=1) throw new IllegalArgumentException("Invalid widget schema");
            WidgetStore.write(getContext(),data);
            WidgetStore.refresh(getContext());
            call.resolve();
        } catch(Exception e) {call.reject("Could not update widgets");}
    }
    @PluginMethod public void consumeRoute(PluginCall call) {
        JSObject out=new JSObject();
        Intent intent=getActivity().getIntent();
        String route=intent==null?null:intent.getStringExtra(WidgetStore.ROUTE);
        if(route!=null) {out.put("route",route);intent.removeExtra(WidgetStore.ROUTE);}
        call.resolve(out);
    }
    @Override protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        String route=intent.getStringExtra(WidgetStore.ROUTE);
        if(route!=null) {
            intent.removeExtra(WidgetStore.ROUTE);
            JSObject out=new JSObject();out.put("route",route);
            notifyListeners("widgetOpened",out,true);
        }
    }
}
