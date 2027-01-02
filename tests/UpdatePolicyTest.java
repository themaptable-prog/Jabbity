package com.themaptable.jabbity;

import java.io.IOException;
import java.net.URL;

public class UpdatePolicyTest {
    private static int checks;
    static void check(boolean ok) {
        checks++;
        if (!ok) throw new AssertionError("Update policy check "+checks);
    }
    private static void verify(boolean first, String pkg, long code, boolean match, boolean debug, int api, int oldest, int newest, boolean shouldPass) {
        try {
            UpdatePolicy.verify(first,pkg,"2026.12.20.10","2026.12.20.10","2026.12.20.9",code,5,match,debug,api,34,oldest,newest,14);
            check(shouldPass);
        } catch (IOException e) {check(!shouldPass);}
    }
    public static void main(String[] args) throws Exception {
        String id=UpdatePolicy.PACKAGE, v="2026.12.20.2";
        check(UpdatePolicy.eligible("2026.12.20.10",v,false));
        check(!UpdatePolicy.eligible(v,v,false));
        check(UpdatePolicy.eligible(v,v,true));
        check(!UpdatePolicy.eligible("2026.12.19.50",v,true));
        check(UpdatePolicy.eligible("2027.01.01.1",v,false));
        for (String bad:new String[]{"2.199.0","2026.02.29.1","2026.01.01.0","2026.01.01.2-test","../"}) {
            try {UpdatePolicy.eligible(bad,v,false);check(false);} catch(IOException e) {check(true);}
        }
        check(UpdatePolicy.trusted(new URL(UpdatePolicy.API)));
        check(UpdatePolicy.trusted(new URL(UpdatePolicy.SOURCE)));
        check(!UpdatePolicy.eligible("2026.12.30.4","2026.12.30.4",false));
        check(UpdatePolicy.eligible("2027.01.02.2","2026.12.30.4",false));
        check(UpdatePolicy.eligible("2027.01.02.2","2027.01.02.1",false));
        check(UpdatePolicy.trusted(new URL(UpdatePolicy.download(v))));
        check(UpdatePolicy.trusted(new URL("https://release-assets.githubusercontent.com/a")));
        for (String bad:new String[]{"http://github.com","https://github.com.example.com","https://github.com:234","https://github.com@localhost","file:///data"}) {
            check(!UpdatePolicy.trusted(new URL(bad)));
        }
        verify(false,id,6,true,false,24,12,15,true);
        verify(true,id,1,false,false,24,12,14,true);
        verify(false,id,6,false,false,24,12,15,false);
        verify(false,id,5,true,false,24,12,15,false);
        verify(false,id,6,true,true,24,12,15,false);
        verify(false,id,6,true,false,35,12,15,false);
        verify(false,id,6,true,false,24,15,15,false);
        verify(false,id,6,true,false,24,12,13,false);
        verify(true,id+".other",6,true,false,24,12,14,false);
        System.out.println(checks+" Android update policy checks passed.");
    }
}
