package com.themaptable.jabbity;

import java.util.Arrays;
import java.util.Collections;
import java.util.List;

public class WidgetViewStateTest {
    static void equal(Object actual,Object expected){
        if(!actual.equals(expected))throw new AssertionError(actual+" != "+expected);
    }
    static void close(float actual,float expected){
        if(Math.abs(actual-expected)>.01f)throw new AssertionError(actual+" != "+expected);
    }
    static void check(boolean yes){if(!yes)throw new AssertionError("widget view policy");}
    public static void main(String[] args){
        List<String> groups=Arrays.asList("one","two","three");
        equal(WidgetViewState.cycle("",groups,1),"one");
        equal(WidgetViewState.cycle("one",groups,1),"two");
        equal(WidgetViewState.cycle("three",groups,1),"");
        equal(WidgetViewState.cycle("",groups,-1),"three");
        equal(WidgetViewState.cycle("missing",groups,-1),"three");
        equal(WidgetViewState.cycle("",Collections.emptyList(),1),"");
        equal(WidgetViewState.selected("two",groups),"two");
        equal(WidgetViewState.selected("deleted",groups),"");
        equal(WidgetViewState.nextTheme("auto"),"dark");
        equal(WidgetViewState.nextTheme("dark"),"light");
        equal(WidgetViewState.nextTheme("light"),"auto");
        check(WidgetViewState.dark("auto",true));
        check(!WidgetViewState.dark("auto",false));
        check(WidgetViewState.dark("dark",false));
        check(!WidgetViewState.dark("light",true));
        equal(WidgetViewState.zoomLabel(-5),"1×");
        equal(WidgetViewState.zoomLabel(1),"1.25×");
        equal(WidgetViewState.zoomLabel(400),"4×");
        // The entire silhouette fits at 1x for wide and narrow widget sizes.
        for(int[] size:new int[][]{{100,250},{480,140},{200,476},{350,700},{1,1}}){
            int w=size[0],h=size[1];
            WidgetViewState.Viewport fit=WidgetViewState.viewport(w,h,0,-100,100);
            check(fit.left>=-.01&&fit.top>=-.01&&fit.right<=w+.01&&fit.bottom<=h+.01);
            close((fit.right-fit.left)/(fit.bottom-fit.top),200f/476f);
            close(fit.overflowX,0f);close(fit.overflowY,0f);
        }
        // Zoomed pixels move in both dimensions and cannot pan beyond the map.
        WidgetViewState.Viewport centre=WidgetViewState.viewport(200,476,3,0,0);
        close(centre.left,-100);close(centre.top,-238);
        WidgetViewState.Viewport topLeft=WidgetViewState.viewport(200,476,3,-100,-100);
        close(topLeft.left,0);close(topLeft.top,0);
        WidgetViewState.Viewport bottomRight=WidgetViewState.viewport(200,476,3,100,100);
        close(bottomRight.right,200);close(bottomRight.bottom,476);
        WidgetViewState.Viewport beyond=WidgetViewState.viewport(200,476,3,500,500);
        close(beyond.right,bottomRight.right);close(beyond.bottom,bottomRight.bottom);
        System.out.println("PASS widget group cycling, dark/light/system theme, zoom, pan boundaries and resized viewports");
    }
}
