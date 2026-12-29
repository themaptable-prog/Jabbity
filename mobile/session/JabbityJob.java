package com.themaptable.jabbity;

import android.app.*;
import android.app.job.*;
import android.content.*;
import android.os.*;
import android.webkit.*;
import com.capacitorjs.plugins.localnotifications.NotificationStorage;
import com.capacitorjs.plugins.localnotifications.TimedNotificationPublisher;
import java.io.*;
import org.json.*;

// Only one WebView may own the active account. Opening the activity stops a
// cold pass before Capacitor reads the same store. No Javascript bridge is
// installed on the worker view.
public final class JabbityJob extends JobService {
    static WebView current;
    private static JabbityJob running;
    private static final String HOME="https://localhost/";
    private final Handler handler=new Handler(Looper.getMainLooper());
    private WebView view;
    private boolean owned;
    private JobParameters task;
    private String ticket;
    private long generation;

    static void starting(){if(running!=null)running.finish(true,true);}
    private void finish(boolean notify,boolean retry){
        generation++;
        handler.removeCallbacksAndMessages(null);
        if(running==this)running=null;
        if(owned && view!=null)view.destroy();
        view=null;owned=false;ticket=null;
        JobParameters p=task;task=null;
        if(notify && p!=null)jobFinished(p,retry);
    }
    @Override public boolean onStopJob(JobParameters p){finish(false,false);return true;}
    @Override public void onDestroy(){finish(false,false);super.onDestroy();}

    private WebResourceResponse asset(String url){
        if(url.startsWith("https://jabbity-stage-api.themaptable.com/v1/") ||
           url.startsWith("https://jabbity-api.themaptable.com/v1/"))return null;
        try{
            if(HOME.equals(url)||url.equals(HOME+"jabbity.js")){
                boolean page=HOME.equals(url);
                InputStream in=getAssets().open(page?"public/index.html":"public/jabbity.js");
                if(page){
                    ByteArrayOutputStream out=new ByteArrayOutputStream();
                    try(InputStream src=in){
                        byte[] buf=new byte[8192];int n;
                        while((n=src.read(buf))!=-1)out.write(buf,0,n);
                    }
                    String html=out.toString("UTF-8").replace("<script src=\"device.js\"></script>","");
                    in=new ByteArrayInputStream(html.getBytes("UTF-8"));
                }
                return new WebResourceResponse(page?"text/html":"application/javascript","UTF-8",in);
            }
        }catch(Exception ignored){}
        return new WebResourceResponse("text/plain","UTF-8",new ByteArrayInputStream(new byte[0]));
    }

    @Override public boolean onStartJob(JobParameters p){
        if(running!=null)return false;
        try{
            JSONObject session=JabbitySession.loadTicket(this);
            if(!session.optBoolean("background"))return false;
            ticket=session.toString();
            task=p;running=this;
            long pass=++generation;
            handler.postDelayed(()->finish(true,true),110000);
            if(current!=null){
                view=current;
                handler.post(()->poll(pass));
            }else{
                owned=true;
                view=new WebView(this);
                WebSettings settings=view.getSettings();
                settings.setJavaScriptEnabled(true);settings.setDomStorageEnabled(true);
                settings.setAllowFileAccess(false);settings.setAllowContentAccess(false);
                settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
                view.setWebViewClient(new WebViewClient(){
                    @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest req){return true;}
                    @Override public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest req){
                        return asset(req.getUrl().toString());
                    }
                    @Override public void onPageFinished(WebView w,String url){
                        if(pass!=generation||view!=w||!HOME.equals(url)||!HOME.equals(w.getUrl()))return;
                        w.evaluateJavascript("if(!window.JabbityNative){window.JabbityResume="+ticket+
                            ";window.JabbityNative={job:true,platform:'android'};const s=document.createElement('script');s.src='jabbity.js';document.body.append(s);}",null);
                        handler.postDelayed(()->poll(pass),750);
                    }
                });
                view.loadUrl(HOME);
            }
            return true;
        }catch(Exception e){finish(false,false);return false;}
    }
    private JSONArray alerts() throws Exception{
        NotificationStorage store=new NotificationStorage(this);
        JSONArray list=new JSONArray();
        for(String id:store.getSavedNotificationIds()){
            JSONObject n=store.getSavedNotificationAsJSObject(id);
            JSONObject e=n==null?null:n.optJSONObject("extra");
            if(e!=null && e.has("token") && id.matches("[0-9]{1,10}"))
                list.put(new JSONObject().put("id",Integer.parseInt(id)).put("token",e.optString("token"))
                    .put("when",e.optLong("when")).put("shared",e.optBoolean("shared")));
        }
        return list;
    }
    private void cancel(JSONArray rows) throws Exception{
        NotificationStorage store=new NotificationStorage(this);
        for(int i=0;i<rows.length();i++){
            JSONObject row=rows.getJSONObject(i);
            int id=row.getInt("id");
            String key=Integer.toString(id);
            JSONObject n=store.getSavedNotificationAsJSObject(key);
            JSONObject e=n==null?null:n.optJSONObject("extra");
            if(e==null||!row.getString("token").equals(e.optString("token"))||row.getLong("when")!=e.optLong("when"))continue;
            PendingIntent pi=PendingIntent.getBroadcast(this,id,new Intent(this,TimedNotificationPublisher.class),
                PendingIntent.FLAG_NO_CREATE|(Build.VERSION.SDK_INT>=31?PendingIntent.FLAG_MUTABLE:0));
            if(pi!=null){getSystemService(AlarmManager.class).cancel(pi);pi.cancel();}
            getSystemService(NotificationManager.class).cancel(id);
            store.deleteNotification(key);
        }
    }
    private void poll(long pass){
        if(pass!=generation)return;
        try{
            String url=view.getUrl();
            if(!HOME.equals(url)&&!(HOME+"index.html").equals(url)){finish(true,true);return;}
            String nonce=Long.toString(SystemClock.elapsedRealtimeNanos());
            String js="(()=>{if(typeof Continuity==='undefined'||typeof window.jabbityObsoleteAlerts!=='function')return null;"+
                "const j=window.__jbJob={id:'"+nonce+"'}; Continuity.background().then(r=>j.done=r.ok?{remove:window.jabbityObsoleteAlerts("+
                alerts()+")}:r).catch(()=>j.done={error:true});return true;})()";
            view.evaluateJavascript(js,v->{
                if(pass!=generation)return;
                if("true".equals(v))waitResult(pass,nonce);
                else handler.postDelayed(()->poll(pass),1000);
            });
        }catch(Exception e){finish(true,true);}
    }
    private void waitResult(long pass,String nonce){
        handler.postDelayed(()->{
            if(pass!=generation)return;
            view.evaluateJavascript("window.__jbJob?.id==='"+nonce+"'?window.__jbJob.done:null",v->{
                if(pass!=generation)return;
                try{
                    if(v==null||"null".equals(v)){waitResult(pass,nonce);return;}
                    JSONObject r=new JSONObject(v);
                    if(r.has("remove") && ticket.equals(JabbitySession.loadTicket(this).toString()))cancel(r.getJSONArray("remove"));
                    finish(true,r.optBoolean("error")||r.optBoolean("busy"));
                }catch(Exception e){finish(true,true);}
            });
        },1000);
    }
}
