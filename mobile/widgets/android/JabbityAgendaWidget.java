package com.themaptable.jabbity;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
public class JabbityAgendaWidget extends AppWidgetProvider {
    @Override public void onUpdate(Context c,AppWidgetManager m,int[] ids){for(int id:ids)WidgetStore.agenda(c,m,id,WidgetStore.read(c));}
    @Override public void onAppWidgetOptionsChanged(Context c,AppWidgetManager m,int id,Bundle opts){WidgetStore.agenda(c,m,id,WidgetStore.read(c));}
    @Override public void onDeleted(Context c,int[] ids){for(int id:ids)WidgetStore.remove(c,id);}
    @Override public void onReceive(Context c,Intent i){super.onReceive(c,i);WidgetStore.received(c,i,false);}
}
