package com.themaptable.jabbity;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.RectF;
import android.net.Uri;
import android.os.Bundle;
import android.util.AtomicFile;
import android.util.Base64;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.text.DateFormat;
import java.util.Date;

final class WidgetStore {
    static final String ROUTE="jabbity.widget.route", ACTION="com.themaptable.jabbity.WIDGET_CAMERA";
    private static final int FLAGS=PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE;
    static AtomicFile file(Context c){return new AtomicFile(new File(c.getNoBackupFilesDir(),"widget-snapshot.json"));}
    static synchronized void write(Context c,JSONObject data) throws Exception {
        AtomicFile f=file(c);
        if(!data.optBoolean("enabled")){f.delete();return;}
        FileOutputStream out=f.startWrite();
        try {out.write(data.toString().getBytes(StandardCharsets.UTF_8));f.finishWrite(out);}
        catch(Exception ex){f.failWrite(out);throw ex;}
    }
    static JSONObject read(Context c) {
        try{return new JSONObject(new String(file(c).readFully(),StandardCharsets.UTF_8));}
        catch(Exception e){return new JSONObject();}
    }
    static SharedPreferences camera(Context c){return c.getSharedPreferences("widget-camera",Context.MODE_PRIVATE);}
    static void remove(Context c,int id){camera(c).edit().remove(id+":side").remove(id+":z").remove(id+":x").remove(id+":y").apply();}
    static PendingIntent open(Context c,int widget,String route) {
        Intent i=new Intent(c,MainActivity.class).setAction(Intent.ACTION_VIEW)
            .setData(Uri.parse("jabbity-widget://open/"+widget+"?route="+Uri.encode(route)))
            .putExtra(ROUTE,route).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(c,0,i,FLAGS);
    }
    static PendingIntent control(Context c,int id,String op) {
        Intent i=new Intent(c,JabbityBodyWidget.class).setAction(ACTION)
            .setData(Uri.parse("jabbity-widget://camera/"+id+"/"+op))
            .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID,id).putExtra("op",op);
        return PendingIntent.getBroadcast(c,0,i,FLAGS);
    }
    static int clamp(int n,int lo,int hi){return Math.min(hi,Math.max(lo,n));}
    static void change(Context c,int id,String op) {
        SharedPreferences p=camera(c);
        int z=p.getInt(id+":z",1), x=p.getInt(id+":x",0),y=p.getInt(id+":y",0);
        boolean back=p.getBoolean(id+":side",false);
        switch(op) {
            case "side":back=!back;break;
            case "in":z=Math.min(3,z+1);break;
            case "out":z=Math.max(1,z-1);break;
            case "up":y-=1;break;
            case "down":y+=1;break;
            case "left":x-=1;break;
            case "right":x+=1;break;
            case "reset":z=1;x=0;y=0;break;
            default:return;
        }
        int lim=(z-1)*2;
        p.edit().putBoolean(id+":side",back).putInt(id+":z",z).putInt(id+":x",clamp(x,-lim,lim)).putInt(id+":y",clamp(y,-lim,lim)).apply();
    }
    static String date(long time){return DateFormat.getDateTimeInstance(DateFormat.MEDIUM,DateFormat.SHORT).format(new Date(time));}
    static void refresh(Context c) {
        AppWidgetManager m=AppWidgetManager.getInstance(c);
        JSONObject data=read(c);
        for(int id:m.getAppWidgetIds(new ComponentName(c,JabbityAgendaWidget.class))) agenda(c,m,id,data);
        for(int id:m.getAppWidgetIds(new ComponentName(c,JabbityBodyWidget.class))) body(c,m,id,data);
    }
    static void agenda(Context c,AppWidgetManager m,int id,JSONObject data) {
        RemoteViews view=new RemoteViews(c.getPackageName(),R.layout.jabbity_widget_agenda);
        view.setOnClickPendingIntent(R.id.widget_title,open(c,id,"agenda"));
        view.setOnClickPendingIntent(R.id.widget_footer,open(c,id,"agenda"));
        view.removeAllViews(R.id.widget_rows);
        JSONArray rows=data.optJSONArray("agenda");boolean enabled=data.optBoolean("enabled");
        Bundle opts=m.getAppWidgetOptions(id);
        int height=opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT,200);
        int count=clamp((height-54)/48,1,7);
        if(!enabled || rows==null || rows.length()==0) {
            RemoteViews row=new RemoteViews(c.getPackageName(),R.layout.jabbity_widget_row);
            row.setTextViewText(R.id.widget_row_time,enabled?"No upcoming reminders":"Enable widgets in Jabbity");
            row.setTextViewText(R.id.widget_row_name,enabled?"Open reminders":"Settings · Privacy");
            row.setOnClickPendingIntent(R.id.widget_row,open(c,id,"agenda"));view.addView(R.id.widget_rows,row);
        } else {
            for(int n=0;n<Math.min(rows.length(),count);n++){
                JSONObject item=rows.optJSONObject(n);if(item==null)continue;
                RemoteViews row=new RemoteViews(c.getPackageName(),R.layout.jabbity_widget_row);
                long when=item.optLong("when");
                row.setTextViewText(R.id.widget_row_time,(when<=System.currentTimeMillis()?"Due · ":"")+date(when));
                String label=item.optString("label");
                row.setTextViewText(R.id.widget_row_name,item.optString("title")+(label.isEmpty()?"":" · "+label));
                row.setOnClickPendingIntent(R.id.widget_row,open(c,id,item.optString("route","agenda")));
                view.addView(R.id.widget_rows,row);
            }
        }
        view.setTextViewText(R.id.widget_footer,enabled?"Updated "+date(data.optLong("updated"))+(rows!=null&&rows.length()>count?" · More in app":""):"Open Jabbity");
        m.updateAppWidget(id,view);
    }
    static Bitmap mapImage(JSONObject d,boolean back,int zoom,int x,int y) {
        if(!d.optBoolean("enabled"))return null;
        try {
            byte[] bytes=Base64.decode(d.optString(back?"back":"front"),Base64.DEFAULT);
            Bitmap src=BitmapFactory.decodeByteArray(bytes,0,bytes.length);
            if(src==null)return null;
            int w=src.getWidth(),h=src.getHeight();
            int cw=Math.max(1,w/zoom),ch=Math.max(1,h/zoom);
            int left=clamp((w-cw)/2+x*w/8,0,w-cw),top=clamp((h-ch)/2+y*h/8,0,h-ch);
            Bitmap out=Bitmap.createBitmap(276,657,Bitmap.Config.ARGB_8888);
            Canvas canvas=new Canvas(out);
            canvas.drawColor(Color.rgb(244,246,249));
            canvas.drawBitmap(src,new Rect(left,top,left+cw,top+ch),new RectF(0,0,276,657),new Paint(Paint.FILTER_BITMAP_FLAG));
            src.recycle();
            return out;
        } catch(Exception e){return null;}
    }
    static void body(Context c,AppWidgetManager m,int id,JSONObject data) {
        RemoteViews v=new RemoteViews(c.getPackageName(),R.layout.jabbity_widget_body);
        SharedPreferences p=camera(c);boolean back=p.getBoolean(id+":side",false);int z=p.getInt(id+":z",1);
        Bitmap image=mapImage(data,back,z,p.getInt(id+":x",0),p.getInt(id+":y",0));
        v.setTextViewText(R.id.widget_body_side,(back?"Back":"Front")+" · "+z+"×");
        v.setTextViewText(R.id.widget_body_status,image==null?"Enable widgets in Jabbity":"Updated "+date(data.optLong("updated")));
        v.setImageViewBitmap(R.id.widget_body_image,image);
        v.setOnClickPendingIntent(R.id.widget_body_image,open(c,id,back?"body:back":"body"));
        v.setOnClickPendingIntent(R.id.widget_body_status,open(c,id,"body"));
        v.setOnClickPendingIntent(R.id.widget_body_title,open(c,id,"body"));
        int[] ids={R.id.widget_side,R.id.widget_zoom_out,R.id.widget_zoom_in,R.id.widget_up,R.id.widget_left,R.id.widget_reset,R.id.widget_right,R.id.widget_down};
        String[] ops={"side","out","in","up","left","reset","right","down"};
        for(int i=0;i<ids.length;i++)v.setOnClickPendingIntent(ids[i],control(c,id,ops[i]));
        m.updateAppWidget(id,v);
    }
}
