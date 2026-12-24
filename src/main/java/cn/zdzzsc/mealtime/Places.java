package cn.zdzzsc.mealtime;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import org.json.JSONObject;
import java.net.URL;
import java.util.Arrays;
import javax.net.ssl.HttpsURLConnection;

final class Places implements LocationListener {
    static final int LOCATION = 81;
    private final Main host;
    private final LocationManager manager;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private int request;
    private Location best;
    private boolean ready,tracking;
    private String incoming;
    private final Runnable timeout = () -> finish("定位超时，请到室外重试或手动输入");

    Places(Main host){
        this.host=host;
        manager=(LocationManager)host.getSystemService(Context.LOCATION_SERVICE);
    }
    private void deliver(String js){
        if(!host.isDestroyed()&&!host.isFinishing())host.web.evaluateJavascript(js,null);
    }
    void receive(Intent intent){
        if(intent==null||!Intent.ACTION_SEND.equals(intent.getAction())||!"text/plain".equals(intent.getType()))return;
        CharSequence text=intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
        if(text==null||text.length()==0)return;
        incoming=text.subSequence(0,Math.min(8192,text.length())).toString();
        flush();
    }
    void loaded(){ready=true;flush();}
    private void flush(){
        if(ready&&incoming!=null){
            deliver("receivePlace("+JSONObject.quote(incoming)+")");
            incoming=null;
        }
    }
    void locate(int id){
        stop();
        request=id;
        if(host.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)!=PackageManager.PERMISSION_GRANTED &&
           host.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)!=PackageManager.PERMISSION_GRANTED){
            host.requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION,Manifest.permission.ACCESS_COARSE_LOCATION},LOCATION);
        }else start();
    }
    void start(){
        if(request==0)return;
        boolean precise=host.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)==PackageManager.PERMISSION_GRANTED;
        if(!precise&&host.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)!=PackageManager.PERMISSION_GRANTED){
            finish("未授权定位，仍可手动添加或从分享导入");return;
        }
        boolean started=false;
        for(String provider:new String[]{LocationManager.GPS_PROVIDER,LocationManager.NETWORK_PROVIDER}){
            if(!precise&&LocationManager.GPS_PROVIDER.equals(provider))continue;
            try{
                if(manager==null||!manager.isProviderEnabled(provider))continue;
                manager.requestLocationUpdates(provider,1000,0,this,Looper.getMainLooper());
                started=true;
            }catch(IllegalArgumentException|SecurityException ignored){}
        }
        if(started){tracking=true;ui.postDelayed(timeout,16000);}
        else finish("定位不可用，请检查系统定位开关和权限");
    }
    @Override public void onLocationChanged(Location value){
        if(request==0||!value.hasAccuracy()||SystemClock.elapsedRealtimeNanos()-value.getElapsedRealtimeNanos()>30000000000L)return;
        if(best==null||value.getAccuracy()<best.getAccuracy())best=value;
        if(best.getAccuracy()<=15)finish("");
    }
    @Override public void onProviderEnabled(String p){}
    @Override public void onProviderDisabled(String p){}
    @Override public void onStatusChanged(String p,int s,Bundle b){}
    void background(){
        if(request!=0&&tracking)finish("定位已停止，请返回后重试");
    }
    void stop(){
        ui.removeCallbacks(timeout);
        if(manager!=null)try{manager.removeUpdates(this);}catch(SecurityException ignored){}
        tracking=false;request=0;best=null;
    }
    private void finish(String message){
        int id=request;
        Location l=best;
        stop();
        if(id==0)return;
        String result=l==null?"null,null,0,"+JSONObject.quote(message):
            l.getLongitude()+","+l.getLatitude()+","+l.getAccuracy()+",''";
        deliver("locationResult("+id+","+result+")");
    }

    private static boolean allowed(Uri u){
        return "https".equals(u.getScheme())&&Arrays.asList("amap.com","www.amap.com","uri.amap.com",
            "surl.amap.com","ditu.amap.com","maps.amap.com","u.amap.com","m.amap.com").contains(u.getEncodedAuthority());
    }
    void openMap(String dest){
        Uri uri=Uri.parse(dest);
        if(!"geo".equals(uri.getScheme())&&!allowed(uri))return;
        Intent view=new Intent(Intent.ACTION_VIEW,uri).setPackage("com.autonavi.minimap");
        try{host.startActivity(view);}
        catch(Exception e){host.tell("未找到可打开此地点的高德地图，请检查安装或更新版本");}
    }
    // Only follow public shared-link redirects on approved hosts. No HTML or POI lookup.
    void expand(int seq,String input){
        new Thread(()->{
            String result="";
            try{
                URL url=new URL(input);
                for(int i=0;i<4;i++){
                    Uri uri=Uri.parse(url.toString());
                    if(!allowed(uri)||!uri.getHost().equals(url.getHost())||url.getPort()!=-1)break;
                    result=url.toString();
                    if(uri.getQueryParameter("position")!=null||uri.getQueryParameter("lat")!=null)break;
                    HttpsURLConnection conn=(HttpsURLConnection)url.openConnection();
                    try{
                        conn.setConnectTimeout(3500);conn.setReadTimeout(3500);
                        conn.setInstanceFollowRedirects(false);
                        int code=conn.getResponseCode();
                        String location=conn.getHeaderField("Location");
                        if(code<300||code>=400||location==null||location.length()>8192)break;
                        url=new URL(url,location);
                    }finally{conn.disconnect();}
                }
            }catch(Exception ignored){}
            final String link=result;
            ui.post(()->deliver("shareResolved("+seq+","+JSONObject.quote(link)+")"));
        }).start();
    }
}
