package com.themaptable.jabbity;

import android.app.job.*;
import android.content.*;
import android.security.keystore.*;
import android.util.Base64;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;

@CapacitorPlugin(name="JabbitySession")
public class JabbitySession extends Plugin {
    private static final String SLOT="jabbity.remember.v1";
    private static final int JOB=41719;
    private static SharedPreferences prefs(Context c){return c.getSharedPreferences(SLOT,0);}
    private static KeyStore store() throws Exception{
        KeyStore ks=KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        return ks;
    }
    static synchronized JSObject loadTicket(Context c) throws Exception{
        String raw=prefs(c).getString("ticket",null);
        if(raw==null)return new JSObject();
        byte[] buf=Base64.decode(raw,Base64.NO_WRAP);
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE,store().getKey(SLOT,null),new GCMParameterSpec(128,buf,0,12));
        return new JSObject(new String(cipher.doFinal(buf,12,buf.length-12),StandardCharsets.UTF_8));
    }
    private static synchronized void forget(Context c) throws Exception{
        c.getSystemService(JobScheduler.class).cancel(JOB);
        boolean done=prefs(c).edit().clear().commit();
        store().deleteEntry(SLOT);
        if(!done)throw new Exception();
    }
    private static synchronized void remember(Context c,JSObject data) throws Exception{
        KeyStore ks=store();
        if(!ks.containsAlias(SLOT)){
            KeyGenerator gen=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
            gen.init(new KeyGenParameterSpec.Builder(SLOT,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
                .setKeySize(256).setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
            gen.generateKey();
        }
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE,ks.getKey(SLOT,null));
        byte[] iv=cipher.getIV(),body=cipher.doFinal(data.toString().getBytes(StandardCharsets.UTF_8));
        if(iv.length!=12)throw new Exception();
        byte[] buf=java.util.Arrays.copyOf(iv,iv.length+body.length);
        System.arraycopy(body,0,buf,iv.length,body.length);
        if(!prefs(c).edit().putString("ticket",Base64.encodeToString(buf,Base64.NO_WRAP)).commit())throw new Exception();
        JobScheduler jobs=c.getSystemService(JobScheduler.class);
        if(!data.optBoolean("background"))jobs.cancel(JOB);
        else if(jobs.schedule(new JobInfo.Builder(JOB,new ComponentName(c,JabbityJob.class))
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPeriodic(900000L).setPersisted(true).build())
            !=JobScheduler.RESULT_SUCCESS){forget(c);throw new Exception();}
    }
    @PluginMethod public void openNotificationSettings(PluginCall call){
        try {
            Intent settings=new Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                .putExtra(android.provider.Settings.EXTRA_APP_PACKAGE,getContext().getPackageName());
            getActivity().startActivity(settings);
            call.resolve();
        } catch(Exception e){call.reject("Notification settings unavailable.");}
    }
    @PluginMethod public void read(PluginCall call){
        try{call.resolve(loadTicket(getContext()));}
        catch(Exception e){call.reject("Could not open the saved session.");}
    }
    @PluginMethod public void clear(PluginCall call){
        try{forget(getContext());call.resolve();}
        catch(Exception e){call.reject("Unable to confirm removal of the saved session.");}
    }
    @PluginMethod public void save(PluginCall call){
        try{
            String key=call.getString("key",""),id=call.getString("id","");
            if(!key.matches("[A-Za-z0-9_-]{43}")||!id.matches("[A-Za-z0-9_-]{24}"))throw new Exception();
            JSObject data=new JSObject();
            data.put("key",key);data.put("id",id);data.put("background",call.getBoolean("background",false));
            remember(getContext(),data);call.resolve();
        }catch(Exception e){call.reject("Could not save. Check This phone after restarting.");}
    }
}
