package com.themaptable.jabbity;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.net.Uri;
import android.os.Bundle;
import android.util.AtomicFile;
import android.util.Base64;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.text.DateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;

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
    static void remove(Context c,int id){
        SharedPreferences.Editor e=camera(c).edit();
        for(String key:new String[]{"side","z","x","y","step","panX","panY","group","theme"}) e.remove(id+":"+key);
        e.apply();
    }
    static PendingIntent open(Context c,int widget,String route) {
        Intent i=new Intent(c,MainActivity.class).setAction(Intent.ACTION_VIEW)
            .setData(Uri.parse("jabbity-widget://open/"+widget+"?route="+Uri.encode(route)))
            .putExtra(ROUTE,route).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(c,0,i,FLAGS);
    }
    static PendingIntent control(Context c,int id,String op,boolean body) {
        Class<? extends AppWidgetProvider> provider=body?JabbityBodyWidget.class:JabbityAgendaWidget.class;
        Intent i=new Intent(c,provider).setAction(ACTION)
            .setData(Uri.parse("jabbity-widget://camera/"+id+"/"+op))
            .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID,id).putExtra("op",op);
        return PendingIntent.getBroadcast(c,0,i,FLAGS);
    }
    static List<String> groupIds(JSONObject data) {
        List<String> ids=new ArrayList<>();
        JSONArray a=data.optJSONArray("groups");
        if(data.optBoolean("enabled")&&a!=null) for(int n=0;n<a.length();n++){
            JSONObject g=a.optJSONObject(n);if(g==null)continue;
            String gid=g.optString("gid");
            if(!gid.isEmpty()&&!ids.contains(gid))ids.add(gid);
        }
        return ids;
    }
    static JSONObject group(JSONObject data,String id) {
        JSONArray a=data.optJSONArray("groups");if(a==null||id.isEmpty())return null;
        for(int n=0;n<a.length();n++){
            JSONObject g=a.optJSONObject(n);if(g!=null&&id.equals(g.optString("gid")))return g;
        }
        return null;
    }
    static String selectedGroup(Context c,int id,JSONObject data){
        return WidgetViewState.selected(camera(c).getString(id+":group",""),groupIds(data));
    }
    static int step(SharedPreferences p,int id){
        // Existing widgets keep their approximate camera when upgraded.
        int old=p.getInt(id+":z",1);
        return WidgetViewState.zoomStep(p.getInt(id+":step",old>=3?4:old==2?3:0));
    }
    static int pan(SharedPreferences p,int id,String axis) {
        return WidgetViewState.clamp(p.getInt(id+":pan"+axis,p.getInt(id+":"+axis.toLowerCase(java.util.Locale.ROOT),0)*25),-100,100);
    }
    static String theme(SharedPreferences p,int id) {
        String s=p.getString(id+":theme","auto");
        return "light".equals(s)||"dark".equals(s)?s:"auto";
    }
    static void change(Context c,int id,String op,JSONObject data,boolean body) {
        SharedPreferences p=camera(c);
        SharedPreferences.Editor e=p.edit();
        switch(op){
            case "theme":e.putString(id+":theme",WidgetViewState.nextTheme(theme(p,id))).apply();return;
            case "group-next":case "group-prev":
                e.putString(id+":group",WidgetViewState.cycle(selectedGroup(c,id,data),groupIds(data),op.equals("group-next")?1:-1)).apply();return;
            case "group-all":e.putString(id+":group","").apply();return;
            default:if(!body)return;
        }
        int z=step(p,id),x=pan(p,id,"X"),y=pan(p,id,"Y");
        boolean back=p.getBoolean(id+":side",false);
        switch(op) {
            case "side":back=!back;break;
            case "in":z++;break;
            case "out":z--;break;
            case "up":y-=25;break;
            case "down":y+=25;break;
            case "left":x-=25;break;
            case "right":x+=25;break;
            case "reset":z=0;x=0;y=0;break; // old pending intent after upgrade
            default:return;
        }
        z=WidgetViewState.zoomStep(z);
        if(z==0){x=0;y=0;}
        e.putBoolean(id+":side",back).putInt(id+":step",z)
            .putInt(id+":panX",WidgetViewState.clamp(x,-100,100)).putInt(id+":panY",WidgetViewState.clamp(y,-100,100)).apply();
    }
    static void received(Context c,Intent i,boolean body){
        if(!ACTION.equals(i.getAction()))return;
        int id=i.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID,-1);
        AppWidgetManager m=AppWidgetManager.getInstance(c);
        Class<? extends AppWidgetProvider> provider=body?JabbityBodyWidget.class:JabbityAgendaWidget.class;
        boolean found=false;
        for(int n:m.getAppWidgetIds(new ComponentName(c,provider)))if(n==id){found=true;break;}
        if(!found)return;
        String op=i.getStringExtra("op");if(op==null)return;
        JSONObject data=read(c);
        change(c,id,op,data,body);
        if(body) body(c,m,id,data);else agenda(c,m,id,data);
    }
    static String date(long time){return DateFormat.getDateTimeInstance(DateFormat.MEDIUM,DateFormat.SHORT).format(new Date(time));}
    static void refresh(Context c) {
        AppWidgetManager m=AppWidgetManager.getInstance(c);
        JSONObject data=read(c);
        for(int id:m.getAppWidgetIds(new ComponentName(c,JabbityAgendaWidget.class))) agenda(c,m,id,data);
        for(int id:m.getAppWidgetIds(new ComponentName(c,JabbityBodyWidget.class))) body(c,m,id,data);
    }
    static final class Palette {
        final boolean dark;
        final int bg,fg,muted,accent,disabled,background,button;
        Palette(boolean dark) {
            this.dark=dark;
            bg=Color.parseColor(dark?"#111827":"#F4F6F9");
            fg=Color.parseColor(dark?"#F1F5F9":"#172033");
            muted=Color.parseColor(dark?"#B8C3D4":"#475569");
            accent=Color.parseColor(dark?"#9DC3FF":"#2759BD");
            disabled=Color.parseColor(dark?"#718096":"#9CA9BC");
            background=dark?R.drawable.jabbity_widget_background_dark:R.drawable.jabbity_widget_background;
            button=dark?R.drawable.jabbity_widget_button_dark:R.drawable.jabbity_widget_button;
        }
    }
    static Palette palette(Context c,int id) {
        boolean night=(c.getResources().getConfiguration().uiMode&Configuration.UI_MODE_NIGHT_MASK)==Configuration.UI_MODE_NIGHT_YES;
        return new Palette(WidgetViewState.dark(theme(camera(c),id),night));
    }
    static void text(RemoteViews v,int view,String value,int color) {
        v.setTextViewText(view,value);v.setTextColor(view,color);
    }
    static void btn(Context c,RemoteViews v,int widget,int view,String title,String description,
                    String op,boolean body,Palette p,boolean enabled) {
        text(v,view,title,enabled?p.fg:p.disabled);
        v.setInt(view,"setBackgroundResource",p.button);
        v.setContentDescription(view,description);
        v.setOnClickPendingIntent(view,enabled?control(c,widget,op,body):null);
    }
    static void groupControls(Context c,RemoteViews v,int id,JSONObject data,boolean body,Palette p,String selected) {
        JSONObject g=group(data,selected);
        String name=g==null?"All groups":g.optString("name","Group");
        if(body){
            JSONObject maps=data.optJSONObject("maps");
            JSONObject layer=g==null?(maps==null?null:maps.optJSONObject("all")):g;
            if(layer!=null&&layer.optInt("clipped")>0)name+=" · 200+";
        }
        boolean any=!groupIds(data).isEmpty();
        btn(c,v,id,R.id.widget_group_prev,"‹","Previous group","group-prev",body,p,any);
        btn(c,v,id,R.id.widget_group_next,"›","Next group","group-next",body,p,any);
        btn(c,v,id,R.id.widget_group_name,name,"Showing "+name+". Tap to show all groups","group-all",body,p,!selected.isEmpty());
        // The label is also informative when All groups is already selected.
        v.setTextColor(R.id.widget_group_name,p.fg);
        String t=theme(camera(c),id);
        btn(c,v,id,R.id.widget_theme,t.equals("dark")?"Dark":t.equals("light")?"Light":"Auto",
            "Widget theme: "+t+". Tap to cycle system, dark and light","theme",body,p,true);
    }
    static int[] size(Context c,AppWidgetManager m,int id,int defaultWidth,int defaultHeight){
        Bundle opts=m.getAppWidgetOptions(id);
        boolean land=c.getResources().getConfiguration().orientation==Configuration.ORIENTATION_LANDSCAPE;
        int w=opts.getInt(land?AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH:AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH,
                opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH,defaultWidth));
        int h=opts.getInt(land?AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT:AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT,
                opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT,defaultHeight));
        if(w<=0)w=opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH,defaultWidth);
        if(h<=0)h=opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT,defaultHeight);
        return new int[]{Math.max(1,w),Math.max(1,h)};
    }
    static void agenda(Context c,AppWidgetManager m,int id,JSONObject data) {
        RemoteViews view=new RemoteViews(c.getPackageName(),R.layout.jabbity_widget_agenda);
        Palette p=palette(c,id);
        view.setInt(R.id.widget_agenda_root,"setBackgroundResource",p.background);
        view.setTextColor(R.id.widget_title,p.fg);
        view.setOnClickPendingIntent(R.id.widget_title,open(c,id,"agenda"));
        view.setOnClickPendingIntent(R.id.widget_footer,open(c,id,"agenda"));
        String selected=selectedGroup(c,id,data);
        groupControls(c,view,id,data,false,p,selected);
        view.removeAllViews(R.id.widget_rows);
        JSONArray rows=data.optJSONArray("agenda");boolean enabled=data.optBoolean("enabled");
        int height=size(c,m,id,200,180)[1];
        int count=WidgetViewState.clamp((height-88)/46,1,10);
        List<JSONObject> filtered=new ArrayList<>();
        if(enabled&&rows!=null)for(int n=0;n<rows.length();n++){
            JSONObject item=rows.optJSONObject(n);
            if(item!=null&&(selected.isEmpty()||selected.equals(item.optString("gid")))) filtered.add(item);
        }
        if(filtered.isEmpty()) {
            RemoteViews row=new RemoteViews(c.getPackageName(),R.layout.jabbity_widget_row);
            text(row,R.id.widget_row_time,enabled?"No upcoming reminders":"Enable widgets in Jabbity",p.accent);
            text(row,R.id.widget_row_name,enabled?"Open reminders":"Settings · Privacy",p.fg);
            row.setOnClickPendingIntent(R.id.widget_row,open(c,id,"agenda"));view.addView(R.id.widget_rows,row);
        } else for(int n=0;n<Math.min(filtered.size(),count);n++){
            JSONObject item=filtered.get(n);
            RemoteViews row=new RemoteViews(c.getPackageName(),R.layout.jabbity_widget_row);
            long when=item.optLong("when");
            text(row,R.id.widget_row_time,(when<=System.currentTimeMillis()?"Due · ":"")+date(when),p.accent);
            String label=item.optString("label");
            text(row,R.id.widget_row_name,item.optString("title")+(label.isEmpty()?"":" · "+label),p.fg);
            row.setOnClickPendingIntent(R.id.widget_row,open(c,id,item.optString("route","agenda")));
            view.addView(R.id.widget_rows,row);
        }
        text(view,R.id.widget_footer,enabled?"Updated "+date(data.optLong("updated"))+(filtered.size()>count?" · More in app":""):"Open Jabbity",p.muted);
        m.updateAppWidget(id,view);
    }
    static Bitmap decode(String encoded) {
        if(encoded==null||encoded.isEmpty())return null;
        byte[] bytes=Base64.decode(encoded,Base64.DEFAULT);
        Bitmap b=BitmapFactory.decodeByteArray(bytes,0,bytes.length);
        if(b==null)throw new IllegalArgumentException("Invalid widget image");
        return b;
    }
    static Bitmap mapImage(JSONObject d,String selected,boolean back,Palette p,int width,int height,WidgetViewState.Viewport vp) {
        if(!d.optBoolean("enabled"))return null;
        Bitmap base=null,markers=null,out=null;
        try {
            String side=back?"back":"front";
            JSONObject maps=d.optJSONObject("maps");
            if(maps!=null){
                JSONObject bg=maps.optJSONObject(p.dark?"dark":"light");
                base=bg==null?null:decode(bg.optString(side));
                JSONObject layer=selected.isEmpty()?maps.optJSONObject("all"):group(d,selected);
                markers=layer==null?null:decode(layer.optString(side));
            } else base=decode(d.optString(side)); // old local snapshot until the app refreshes
            if(base==null)return null;
            out=Bitmap.createBitmap(width,height,Bitmap.Config.ARGB_8888);
            Canvas canvas=new Canvas(out);
            canvas.drawColor(p.bg);
            RectF dest=new RectF(vp.left,vp.top,vp.right,vp.bottom);
            Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG|Paint.FILTER_BITMAP_FLAG);
            canvas.drawBitmap(base,null,dest,paint);
            if(markers!=null)canvas.drawBitmap(markers,null,dest,paint);
            return out;
        } catch(Exception e){if(out!=null)out.recycle();return null;}
        finally {if(base!=null)base.recycle();if(markers!=null)markers.recycle();}
    }
    static void body(Context c,AppWidgetManager m,int id,JSONObject data) {
        RemoteViews v=new RemoteViews(c.getPackageName(),R.layout.jabbity_widget_body);
        Palette colors=palette(c,id);
        v.setInt(R.id.widget_body_root,"setBackgroundResource",colors.background);
        SharedPreferences p=camera(c);boolean back=p.getBoolean(id+":side",false);
        int z=step(p,id),x=pan(p,id,"X"),y=pan(p,id,"Y");
        String selected=selectedGroup(c,id,data);
        groupControls(c,v,id,data,true,colors,selected);
        int[] dp=size(c,m,id,200,280);
        // Size-specific viewport, independent of the source image aspect.
        // A bounded bitmap avoids hitting the launcher's RemoteViews limit.
        boolean pan=z>0;
        float density=c.getResources().getDisplayMetrics().density;
        float rawW=Math.max(48,dp[0]-16)*density;
        float rawH=Math.max(48,dp[1]-16-32-34-15-(pan?32:0))*density;
        float scale=Math.min(1f,Math.min(1000f/Math.max(rawW,rawH),(float)Math.sqrt(600000f/(rawW*rawH))));
        int w=Math.max(1,Math.round(rawW*scale)),h=Math.max(1,Math.round(rawH*scale));
        WidgetViewState.Viewport vp=WidgetViewState.viewport(w,h,z,x,y);
        Bitmap image=mapImage(data,selected,back,colors,w,h,vp);
        v.setImageViewBitmap(R.id.widget_body_image,image);
        v.setViewVisibility(R.id.widget_body_image,image==null?View.INVISIBLE:View.VISIBLE);
        v.setViewVisibility(R.id.widget_body_empty,image==null?View.VISIBLE:View.GONE);
        text(v,R.id.widget_body_empty,data.optBoolean("enabled")?"Open Jabbity to refresh the body map":"Enable widgets in Jabbity",colors.muted);
        text(v,R.id.widget_body_status,image==null?"Open Jabbity":"Updated "+date(data.optLong("updated")),colors.muted);
        v.setOnClickPendingIntent(R.id.widget_body_image,open(c,id,back?"body:back":"body"));
        v.setOnClickPendingIntent(R.id.widget_body_empty,open(c,id,back?"body:back":"body"));
        btn(c,v,id,R.id.widget_side,back?"Back":"Front","Switch front or back","side",true,colors,image!=null);
        btn(c,v,id,R.id.widget_zoom_out,"−","Zoom out","out",true,colors,image!=null&&z>0);
        btn(c,v,id,R.id.widget_zoom_in,"+","Zoom in","in",true,colors,image!=null&&z<WidgetViewState.ZOOMS.length-1);
        text(v,R.id.widget_zoom_level,WidgetViewState.zoomLabel(z),colors.muted);
        v.setViewVisibility(R.id.widget_pan_controls,pan&&image!=null?View.VISIBLE:View.GONE);
        btn(c,v,id,R.id.widget_left,"←","Pan left","left",true,colors,vp.overflowX>1&&x>-100);
        btn(c,v,id,R.id.widget_right,"→","Pan right","right",true,colors,vp.overflowX>1&&x<100);
        btn(c,v,id,R.id.widget_up,"↑","Pan up","up",true,colors,vp.overflowY>1&&y>-100);
        btn(c,v,id,R.id.widget_down,"↓","Pan down","down",true,colors,vp.overflowY>1&&y<100);
        m.updateAppWidget(id,v);
    }
}
