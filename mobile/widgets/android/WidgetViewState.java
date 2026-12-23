package com.themaptable.jabbity;

import java.util.List;

/** Pure widget view maths. No app records, Android APIs, or network. */
final class WidgetViewState {
    static final String ALL = "";
    static final float[] ZOOMS = {1f, 1.25f, 1.5f, 2f, 3f, 4f};
    static int clamp(int n,int lo,int hi){return Math.min(hi,Math.max(lo,n));}
    static int zoomStep(int value){return clamp(value,0,ZOOMS.length-1);}
    static String selected(String id,List<String> groups){return groups.contains(id)?id:ALL;}
    static String cycle(String id,List<String> groups,int delta){
        int index=groups.indexOf(id)+1;
        int next=Math.floorMod(index+delta,groups.size()+1);
        return next==0?ALL:groups.get(next-1);
    }
    static String nextTheme(String theme){
        switch(theme){case "auto":return "dark";case "dark":return "light";default:return "auto";}
    }
    static boolean dark(String theme,boolean night){
        return "dark".equals(theme)||("auto".equals(theme)&&night);
    }
    static String zoomLabel(int step){
        float value=ZOOMS[zoomStep(step)];
        return (value==(int)value?Integer.toString((int)value):Float.toString(value))+"×";
    }
    static final class Viewport {
        final float left,top,right,bottom,overflowX,overflowY;
        Viewport(float left,float top,float width,float height,int w,int h){
            this.left=left;this.top=top;right=left+width;bottom=top+height;
            overflowX=Math.max(0,width-w);overflowY=Math.max(0,height-h);
        }
    }
    static Viewport viewport(int width,int height,int step,int panX,int panY) {
        int w=Math.max(1,width),h=Math.max(1,height);
        float scale=Math.min(w/200f,h/476f)*ZOOMS[zoomStep(step)];
        float sw=200*scale,sh=476*scale;
        float x=Math.max(0,sw-w)*clamp(panX,-100,100)/200f;
        float y=Math.max(0,sh-h)*clamp(panY,-100,100)/200f;
        return new Viewport((w-sw)/2f-x,(h-sh)/2f-y,sw,sh,w,h);
    }
}
