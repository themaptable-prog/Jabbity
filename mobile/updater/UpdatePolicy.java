package com.themaptable.jabbity;

import java.io.IOException;
import java.net.URL;
import java.util.Calendar;
import java.util.GregorianCalendar;
import java.util.Locale;
import java.util.TimeZone;

/** Plain Java rules shared by metadata selection and the final APK check. */
final class UpdatePolicy {
    static final String PACKAGE = "com.themaptable.jabbity";
    static final String REPO = "themaptable-prog/Jabbity";
    static final String API = "https://api.github.com/repos/" + REPO + "/releases/latest";
    // Advisory only. Never accept an APK address, checksum or build from main.
    static final String SOURCE = "https://api.github.com/repos/" + REPO + "/contents/package.json?ref=main";
    static final int MAX_BYTES = 96 * 1024 * 1024;
    private UpdatePolicy() {}

    static String name(String version) { return "Jabbity-Release-v" + version + ".apk"; }
    static String download(String version) {
        return "https://github.com/" + REPO + "/releases/download/v" + version + "/" + name(version);
    }
    static boolean trusted(URL url) {
        if (!"https".equals(url.getProtocol()) || url.getUserInfo() != null ||
                (url.getPort() != -1 && url.getPort() != 443)) return false;
        String host = url.getHost().toLowerCase(Locale.ROOT);
        return host.equals("api.github.com") || host.equals("github.com")
            || host.equals("release-assets.githubusercontent.com") || host.equals("objects.githubusercontent.com")
            || host.equals("github-production-release-asset-2e65be.s3.amazonaws.com");
    }
    private static int[] parse(String s) throws IOException {
        if (s == null || !s.matches("[0-9]{4}\\.[0-9]{2}\\.[0-9]{2}\\.[1-9][0-9]{0,8}"))
            throw new IOException("This release has an unrecognised version.");
        String[] fields = s.split("\\.");
        int[] n = new int[4];
        for (int i=0; i<4; i++) n[i] = Integer.parseInt(fields[i]);
        Calendar cal = new GregorianCalendar(TimeZone.getTimeZone("UTC"));
        cal.setLenient(false);
        cal.clear();
        cal.set(n[0], n[1]-1, n[2]);
        try { cal.getTimeInMillis(); }
        catch (IllegalArgumentException e) { throw new IOException("Invalid release date."); }
        return n;
    }
    static boolean eligible(String candidate, String installed, boolean firstInstall) throws IOException {
        int[] a = parse(candidate), b = parse(installed);
        for (int i=0; i<4; i++) if (a[i]!=b[i]) return a[i]>b[i];
        return firstInstall;
    }
    static void verify(boolean firstInstall, String pkg, String expected, String actual, String current,
                       long code, long installedCode, boolean sameSignature, boolean debug, int minSdk,
                       int deviceSdk, int oldest, int newest, int currentSchema) throws IOException {
        if (!PACKAGE.equals(pkg) || debug || !expected.equals(actual) ||
                !eligible(actual,current,firstInstall) || code<=0 || (!firstInstall && code<=installedCode))
            throw new IOException("This APK is not a compatible newer Jabbity release.");
        if (!firstInstall && !sameSignature)
            throw new IOException("The signing key changed. Keep the current app and contact the publisher.");
        if (minSdk>deviceSdk) throw new IOException("This release needs a newer version of Android.");
        if (oldest<1 || currentSchema<oldest || currentSchema>newest)
            throw new IOException("This release cannot migrate your current data format. Keep the existing app.");
    }
}
