package com.themaptable.jabbity;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import java.util.Arrays;
import android.content.ComponentName;
public class JabbityBodyWidget extends AppWidgetProvider {
    @Override public void onUpdate(Context c,AppWidgetManager m,int[] ids){for(int id:ids)WidgetStore.body(c,m,id,WidgetStore.read(c));}
    @Override public void onAppWidgetOptionsChanged(Context c,AppWidgetManager m,int id,Bundle opts){WidgetStore.body(c,m,id,WidgetStore.read(c));}
    @Override public void onDeleted(Context c,int[] ids){for(int id:ids)WidgetStore.remove(c,id);}
    @Override public void onReceive(Context c,Intent i){
        super.onReceive(c,i);
        if(!WidgetStore.ACTION.equals(i.getAction()))return;
        int id=i.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID,-1);
        AppWidgetManager m=AppWidgetManager.getInstance(c);
        if(Arrays.stream(m.getAppWidgetIds(new ComponentName(c,JabbityBodyWidget.class))).noneMatch(n->n==id))return;
        String op=i.getStringExtra("op");if(op==null)return;
        WidgetStore.change(c,id,op);WidgetStore.body(c,m,id,WidgetStore.read(c));
    }
}
