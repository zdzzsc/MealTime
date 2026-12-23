package cn.zdzzsc.mealtime;

import android.app.AlertDialog;
import android.content.*;
import android.content.pm.*;
import android.net.*;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import java.net.*;
import java.io.*;
import java.security.*;
import java.util.*;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.*;

final class Updates {
    private final Main host;
    private final SharedPreferences prefs;
    private final File apk;
    private final AtomicBoolean busy=new AtomicBoolean();
    private final String repo="https://github.com/zdzzsc/MealTime/releases/download/";
    private static final long DAY=86400000L;
    Updates(Main context){
        host=context;
        prefs=host.getSharedPreferences("updates",0);
        File dir=new File(host.getCacheDir(),"updates");
        dir.mkdirs();
        apk=new File(dir,"MealTime.apk");
    }
    boolean setting(int i){return prefs.getBoolean("opt"+i,true);}
    void configure(int i,boolean value){prefs.edit().putBoolean("opt"+i,value).apply();}
    long last(){return prefs.getLong("last",0);}
    void clean(){if(!busy.get())apk.delete();}
    boolean wireless(){
        ConnectivityManager cm=host.getSystemService(ConnectivityManager.class);
        NetworkCapabilities caps=cm.getNetworkCapabilities(cm.getActiveNetwork());
        return caps!=null&&caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI);
    }
    InputStream open(String url)throws Exception{
        for(int i=0;i<6;i++){
            URL u=new URL(url);
            String h=u.getHost();
            if(!u.getProtocol().equals("https")||!(h.equals("api.github.com")||h.equals("github.com")||h.endsWith(".githubusercontent.com")))throw new IOException();
            HttpURLConnection c=(HttpURLConnection)u.openConnection();
            c.setConnectTimeout(8000);c.setReadTimeout(16000);c.setInstanceFollowRedirects(false);
            c.setRequestProperty("User-Agent","MealTime-Android");
            int code=c.getResponseCode();
            if(code==200)return c.getInputStream();
            String next=c.getHeaderField("Location");c.disconnect();
            if(code<300||code>=400||next==null)throw new IOException();
            url=new URL(u,next).toString();
        }
        throw new IOException();
    }
    boolean trusted(File file,String version)throws Exception{
        PackageManager pm=host.getPackageManager();
        PackageInfo here=pm.getPackageInfo(host.getPackageName(),PackageManager.GET_SIGNATURES);
        PackageInfo next=pm.getPackageArchiveInfo(file.getPath(),PackageManager.GET_SIGNATURES);
        return next!=null&&here.packageName.equals(next.packageName)&&next.versionCode>here.versionCode
            &&version.equals("v"+next.versionName)&&here.signatures!=null&&here.signatures.length>0&&Arrays.equals(here.signatures,next.signatures);
    }
    void check(boolean manual){
        long now=System.currentTimeMillis();
        if(!manual&&(!setting(0)||now-prefs.getLong("attempt",0)<DAY))return;
        if(!busy.compareAndSet(false,true)){if(manual)host.tell("正在检查");return;}
        if(manual)host.tell("正在检查更新");
        new Thread(()->{
            File part=new File(apk.getParentFile(),"incoming.tmp");
            try{
                if(!manual&&setting(1)&&!wireless())return;
                prefs.edit().putLong("attempt",now).apply();
                ByteArrayOutputStream buf=new ByteArrayOutputStream();
                try(InputStream in=open("https://api.github.com/repos/zdzzsc/MealTime/releases/latest")){
                    host.copy(in,buf,1048576);
                }
                JSONObject data=new JSONObject(buf.toString("UTF-8"));
                String tag=data.getString("tag_name");
                if(!tag.matches("v[0-9]+[.][0-9]+[.][0-9]+"))throw new IOException();
                prefs.edit().putLong("last",now).apply();
                String[] remote=tag.substring(1).split("[.]");
                String[] current=host.getPackageManager().getPackageInfo(host.getPackageName(),0).versionName.split("[.]");
                boolean newer=false;
                for(int i=0;i<3;i++){
                    int diff=Integer.compare(Integer.parseInt(remote[i]),Integer.parseInt(current[i]));
                    if(diff!=0){newer=diff>0;break;}
                }
                if(!newer){if(manual)host.tell("已是最新版本");return;}
                if(!manual&&tag.equals(prefs.getString("skip","")))return;
                if(setting(1)&&!wireless()){if(manual)host.tell("请连接 Wi-Fi 后重试");return;}
                JSONArray assets=data.getJSONArray("assets");
                JSONObject asset=null;
                for(int i=0;i<assets.length();i++){
                    JSONObject a=assets.getJSONObject(i);
                    if(a.getString("name").equals("MealTime.apk"))asset=a;
                }
                if(asset==null)throw new IOException();
                String url=asset.getString("browser_download_url");
                if(!url.equals(repo+tag+"/MealTime.apk"))throw new IOException();
                MessageDigest sha=MessageDigest.getInstance("SHA-256");
                try(InputStream in=open(url);FileOutputStream out=new FileOutputStream(part)){
                    byte[] bytes=new byte[65536];int n;
                    while((n=in.read(bytes))!=-1){
                        if((!manual&&!setting(0))||(setting(1)&&!wireless())||part.length()+n>268435456L)throw new IOException();
                        sha.update(bytes,0,n);out.write(bytes,0,n);
                    }
                }
                String digest=String.format(Locale.ROOT,"sha256:%064x",new java.math.BigInteger(1,sha.digest()));
                if(!digest.equals(asset.getString("digest"))||part.length()!=asset.getLong("size")||!trusted(part,tag)||!part.renameTo(apk))throw new IOException();
                host.runOnUiThread(()->{
                    if(host.isFinishing()||host.isDestroyed()||(!manual&&!setting(0)))return;
                    new AlertDialog.Builder(host).setTitle("今日食光 "+tag)
                    .setMessage("安装包已验证 · "+String.format(Locale.ROOT,"%.1f MB",apk.length()/1048576.0)+"\n"+data.optString("body"))
                    .setPositiveButton("安装",(d,w)->install(tag))
                    .setNeutralButton("跳过此版本",(d,w)->prefs.edit().putString("skip",tag).apply())
                    .setNegativeButton("稍后提醒",null).show();
                });
            }catch(Exception e){if(manual)host.tell("无法连接 GitHub 或安装包未通过校验");}
            finally{part.delete();busy.set(false);}
        }).start();
    }
    void install(String tag){
        try{
            if(!trusted(apk,tag))throw new IOException();
            if(!host.getPackageManager().canRequestPackageInstalls()){
                host.tell("允许安装后，请返回关于卡片重新检查更新");
                host.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+host.getPackageName())));
                return;
            }
            Uri uri=FileProvider.getUriForFile(host,host.getPackageName()+".files",apk);
            host.startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(uri,"application/vnd.android.package-archive").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
        }catch(Exception e){host.tell("无法安装，请重新检查更新");}
    }
}