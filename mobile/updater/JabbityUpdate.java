package com.themaptable.jabbity;

import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;
import javax.net.ssl.HttpsURLConnection;

/** No timer, startup request, WebView networking, analytics or background work.
 * The bridge accepts a version for confirmation, never a URL or a file path.
 * Revalidate the private file immediately before granting Android read access. */
@CapacitorPlugin(name="JabbityUpdate")
public class JabbityUpdate extends Plugin {
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private String version, digest;
    private long expectedSize;
    private boolean verified;
    private static final class Refused extends IOException {
        Refused(String message) { super(message); }
    }
    private interface Task { JSObject run() throws Exception; }
    private void execute(PluginCall call, Task task) {
        worker.execute(()->{
            try { call.resolve(task.run()); }
            catch (Refused e) { call.reject(e.getMessage()); }
            catch (IOException e) { call.reject("Unable to read the update. Check your connection and free storage, then try again."); }
            catch (Exception e) { call.reject("The update could not be verified. Keep using the installed app."); }
        });
    }
    @Override protected void handleOnDestroy() { worker.shutdownNow(); super.handleOnDestroy(); }
    private File apk() { return new File(getContext().getCacheDir(),"updates/Jabbity.apk"); }
    private void reset() {
        version=null; digest=null; verified=false; expectedSize=0;
        if (apk().exists()) apk().delete();
    }
    private static InputStream open(String address, int max, boolean metadata) throws Exception {
        URL url=new URL(address);
        for (int i=0; i<5; i++) {
            if (!UpdatePolicy.trusted(url)) throw new Refused("Untrusted update download location.");
            HttpsURLConnection conn=(HttpsURLConnection)url.openConnection();
            conn.setUseCaches(false);
            conn.setInstanceFollowRedirects(false);
            boolean advisory = UpdatePolicy.SOURCE.equals(address);
            conn.setConnectTimeout(advisory ? 3000 : 12000);
            conn.setReadTimeout(advisory ? 3000 : 25000);
            conn.setRequestProperty("User-Agent","Jabbity-Android-Update");
            conn.setRequestProperty("Accept",metadata ? "application/vnd.github+json" : "application/octet-stream");
            conn.setRequestProperty("Accept-Encoding","identity");
            boolean streaming=false;
            try {
                int status=conn.getResponseCode();
                if (advisory && status!=200) return null;
                if (metadata && status==404) return null;
                if (status==429 || (status==403 && "0".equals(conn.getHeaderField("X-RateLimit-Remaining"))))
                    throw new Refused("GitHub has temporarily limited requests. Wait before checking again.");
                if (status==403) throw new Refused("GitHub denied access. Check that the release is public.");
                if (status==301 || status==302 || status==303 || status==307 || status==308) {
                    url=new URL(url,conn.getHeaderField("Location"));
                    continue;
                }
                if (status!=200) throw new Refused("GitHub could not supply this update. Try again later.");
                if (conn.getContentLengthLong()>max) throw new Refused("The update exceeds the size limit.");
                InputStream stream=conn.getInputStream();
                streaming=true;
                return new FilterInputStream(stream) {
                    @Override public void close() throws IOException {
                        try { super.close(); } finally { conn.disconnect(); }
                    }
                };
            } finally { if (!streaming) conn.disconnect(); }
        }
        throw new Refused("Too many redirects from the release server.");
    }
    private static JSONObject json(InputStream in,int limit) throws Exception {
        try (ByteArrayOutputStream bytes=new ByteArrayOutputStream()) {
            byte[] buf=new byte[4096];
            int len;
            while ((len=in.read(buf))!=-1) {
                if (bytes.size()+len>limit) throw new Refused("The update information is too large.");
                bytes.write(buf,0,len);
            }
            return new JSONObject(bytes.toString("UTF-8"));
        }
    }
    private boolean preview() { return getContext().getPackageName().equals(UpdatePolicy.PACKAGE+".preview4"); }
    private boolean releaseInstalled() {
        try { getContext().getPackageManager().getPackageInfo(UpdatePolicy.PACKAGE,0); return true; }
        catch (PackageManager.NameNotFoundException e) { return false; }
    }
    private JSObject result(String status) {
        JSObject r=new JSObject();
        r.put("status",status); r.put("preview",preview());
        if (version!=null) {r.put("version",version); r.put("bytes",expectedSize);}
        return r;
    }
    // A failed source lookup must never block, select or authorize an APK.
    private JSObject noUpdate(String installed, String published) {
        JSObject reply=result(published==null ? "empty" : "current");
        reply.put("installedVersion",installed);
        if (published!=null) reply.put("publishedVersion",published);
        try (InputStream stream=open(UpdatePolicy.SOURCE,64*1024,true)) {
            if (stream==null) return reply;
            JSONObject data=json(stream,64*1024);
            if (!"base64".equals(data.optString("encoding"))) return reply;
            byte[] bytes=android.util.Base64.decode(data.getString("content"),android.util.Base64.DEFAULT);
            String source=new JSONObject(new String(bytes,"UTF-8")).getJSONObject("jabbityRelease").getString("version");
            if (UpdatePolicy.eligible(source,installed,false) &&
                    (published==null || UpdatePolicy.eligible(source,published,false))) reply.put("sourceVersion",source);
        } catch (Exception ignored) { /* The release check has already completed. */ }
        return reply;
    }
    @PluginMethod public void check(PluginCall call) {
        execute(call,()->{
            reset();
            if (preview() && releaseInstalled()) return result("installed");
            String current=getContext().getPackageManager().getPackageInfo(getContext().getPackageName(),0).versionName;
            try (InputStream stream=open(UpdatePolicy.API,1024*1024,true)) {
                if (stream==null) return noUpdate(current,null);
                JSONObject r=json(stream,1024*1024);
                String tag=r.getString("tag_name");
                if (r.getBoolean("draft") || r.getBoolean("prerelease") || !tag.startsWith("v"))
                    throw new Refused("No compatible stable release is available.");
                String candidate=tag.substring(1);
                if (!UpdatePolicy.eligible(candidate,current,preview())) return noUpdate(current,candidate);
                JSONArray assets=r.getJSONArray("assets");
                for (int i=0;i<assets.length();i++) {
                    JSONObject asset=assets.getJSONObject(i);
                    if (!UpdatePolicy.name(candidate).equals(asset.getString("name"))) continue;
                    String hash=asset.optString("digest","");
                    long bytes=asset.getLong("size");
                    if (!UpdatePolicy.download(candidate).equals(asset.getString("browser_download_url")) ||
                        !"uploaded".equals(asset.optString("state")) || !hash.matches("sha256:[A-Fa-f0-9]{64}") ||
                        bytes<=0 || bytes>UpdatePolicy.MAX_BYTES) throw new Refused("The APK for "+tag+" has incomplete or invalid download details. Check again after publication.");
                    version=candidate; digest=hash.substring(7); expectedSize=bytes;
                    return result("available");
                }
                throw new Refused("GitHub lists "+tag+" but its Android APK is missing. Expected "+UpdatePolicy.name(candidate)+".");
            }
        });
    }
    private void requireVersion(PluginCall call) throws Refused {
        if (version==null || !version.equals(call.getString("version"))) throw new Refused("Check for updates again.");
        if (preview() && releaseInstalled()) throw new Refused("Open the installed Jabbity release to update it.");
    }
    @PluginMethod public void download(PluginCall call) {
        execute(call,()->{
            requireVersion(call);
            verified=false;
            File file=apk();
            try {
                if (!file.getParentFile().isDirectory() && !file.getParentFile().mkdirs()) throw new IOException();
                try (InputStream in=open(UpdatePolicy.download(version),UpdatePolicy.MAX_BYTES,false);
                     FileOutputStream out=new FileOutputStream(file)) {
                    byte[] block=new byte[32768];
                    long total=0;
                    int n;
                    while ((n=in.read(block))!=-1) {
                        total+=n;
                        if (total>expectedSize || Thread.currentThread().isInterrupted()) throw new Refused("Download interrupted or unexpected length.");
                        out.write(block,0,n);
                    }
                    out.getFD().sync();
                }
                verify(file,call.getInt("schema",0));
                verified=true;
                return result("verified");
            } finally { if (!verified) file.delete(); }
        });
    }
    private static String sha256(File file) throws Exception {
        MessageDigest sha=MessageDigest.getInstance("SHA-256");
        try (InputStream in=new java.io.FileInputStream(file)) {
            byte[] buffer=new byte[32768]; int len;
            while ((len=in.read(buffer))!=-1) sha.update(buffer,0,len);
        }
        StringBuilder value=new StringBuilder();
        for (byte b:sha.digest()) value.append(String.format(Locale.ROOT,"%02x",b & 255));
        return value.toString();
    }
    @SuppressWarnings("deprecation")
    private static Signature[] signatures(PackageInfo info) {
        if (Build.VERSION.SDK_INT>=28) return info.signingInfo==null ? null : info.signingInfo.getApkContentsSigners();
        return info.signatures;
    }
    @SuppressWarnings("deprecation")
    private void verify(File file,int schema) throws Exception {
        if (file.length()!=expectedSize || !sha256(file).equalsIgnoreCase(digest))
            throw new Refused("The APK did not match the GitHub checksum. Download it again.");
        PackageManager pm=getContext().getPackageManager();
        int flags=Build.VERSION.SDK_INT>=28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
        PackageInfo next=pm.getPackageArchiveInfo(file.getAbsolutePath(),flags);
        PackageInfo now=pm.getPackageInfo(getContext().getPackageName(),flags);
        if (next==null || next.applicationInfo==null) throw new Refused("Android could not read this APK.");
        Signature[] a=signatures(now), b=signatures(next);
        if (a==null || b==null || a.length!=1 || b.length!=1) throw new Refused("Android could not verify a single APK signer.");
        JSONObject metadata;
        try (ZipFile archive=new ZipFile(file)) {
            ZipEntry info=archive.getEntry("assets/jabbity-update.json");
            if (info==null) throw new Refused("The release has no data compatibility information.");
            try (InputStream in=archive.getInputStream(info)) { metadata=json(in,4096); }
        }
        if (!version.equals(metadata.getString("version"))) throw new Refused("Release metadata does not match.");
        try {
            UpdatePolicy.verify(preview(),next.packageName,version,next.versionName,now.versionName,
                Build.VERSION.SDK_INT>=28 ? next.getLongVersionCode() : next.versionCode,
                Build.VERSION.SDK_INT>=28 ? now.getLongVersionCode() : now.versionCode,
                a[0].equals(b[0]), (next.applicationInfo.flags & ApplicationInfo.FLAG_DEBUGGABLE)!=0,
                next.applicationInfo.minSdkVersion,Build.VERSION.SDK_INT,metadata.getInt("oldestSchema"),
                metadata.getInt("schema"),schema);
        } catch (IOException e) { throw new Refused(e.getMessage()); }
    }
    private boolean permitted() {
        return Build.VERSION.SDK_INT<26 || getContext().getPackageManager().canRequestPackageInstalls();
    }
    @PluginMethod public void allowInstalls(PluginCall call) {
        execute(call,()->{
            requireVersion(call);
            if (!verified) throw new Refused("Verify the download first.");
            if (!permitted() && Build.VERSION.SDK_INT>=26) {
                Intent i=new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+getContext().getPackageName()));
                getActivity().startActivity(i);
            }
            return result("return");
        });
    }
    @PluginMethod public void install(PluginCall call) {
        execute(call,()->{
            requireVersion(call);
            if (!verified) throw new Refused("Verify the download first.");
            if (!permitted()) return result("permission");
            File file=apk();
            verify(file,call.getInt("schema",0));
            Uri uri=FileProvider.getUriForFile(getContext(),getContext().getPackageName()+".fileprovider",file);
            Intent view=new Intent(Intent.ACTION_VIEW).setDataAndType(uri,"application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().startActivity(view);
            return result("installer");
        });
    }
    @PluginMethod public void discard(PluginCall call) { execute(call,()->{ reset(); return result("cleared"); }); }
}
