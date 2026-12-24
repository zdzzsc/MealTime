package cn.zdzzsc.mealtime;
import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.util.AtomicFile;
import android.webkit.*;
import android.widget.Toast;
import java.io.*;
import java.util.*;
import java.security.*;
import org.json.*;
import java.util.zip.*;
import java.nio.charset.StandardCharsets;

public class Main extends Activity {
    WebView web;
    Places places;
    AtomicFile file;
    MealsDb database;
    Updates updates;
    String pending;
    byte[] pendingExport;
    
    ValueCallback<Uri[]> photo;
    public void onCreate(Bundle b){
        super.onCreate(b);
        file=new AtomicFile(new File(getFilesDir(),"menu.json"));
        images=new File(getFilesDir(),"photos");
        images.mkdirs();
        database=new MealsDb(this);
        updates=new Updates(this);
        places=new Places(this);
        if(b==null)places.receive(getIntent());
        web=new WebView(this);
        setContentView(web);
        getWindow().setStatusBarColor(0xff40572e);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setBuiltInZoomControls(true);
        web.getSettings().setDisplayZoomControls(false);
        web.getSettings().setAllowContentAccess(false);
        web.setWebViewClient(new WebViewClient(){
            @Override public void onPageFinished(WebView v,String url){
                if("file:///android_asset/index.html".equals(url))places.loaded();
            }
            public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
                Uri u=r.getUrl();
                if("photos.local".equals(u.getHost())){
                    String name=u.getLastPathSegment();
                    try{if(name!=null&&photoName(name))return original(name);}
                    catch(Exception ignored){}
                    return new WebResourceResponse("text/plain","UTF-8",null);
                }
                if(!"file".equals(u.getScheme()))return new WebResourceResponse("text/plain","UTF-8",null);
                return null;
            }
            public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return true;}
        });
        web.setWebChromeClient(new WebChromeClient(){
            public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> cb,FileChooserParams p){
                if(photo!=null)photo.onReceiveValue(null);
                photo=cb;
                pick(3);
                return true;
            }
        });
        web.addJavascriptInterface(new Store(),"Device");
        web.loadUrl("file:///android_asset/index.html");
    }
    WebResourceResponse original(String name)throws IOException{
        File img=new File(images,name);
        android.graphics.BitmapFactory.Options opt=new android.graphics.BitmapFactory.Options();
        opt.inJustDecodeBounds=true;
        android.graphics.BitmapFactory.decodeFile(img.getPath(),opt);
        return new WebResourceResponse(opt.outMimeType==null?"image/jpeg":opt.outMimeType,null,new FileInputStream(img));
    }
    synchronized byte[] read() throws Exception {
        String json=database.read();
        return json.isEmpty()?file.readFully():json.getBytes(StandardCharsets.UTF_8);
    }
    File images;
    final Object ioLock=new Object();
    volatile boolean importing=false;
    static final long META_LIMIT=Math.max(40L*1024*1024,Runtime.getRuntime().maxMemory()/12);
    static boolean photoName(String name){return name.matches("[0-9a-f]{64}[.]jpg");}
    Set<String> refs(String json)throws Exception{
        JSONObject root=new JSONObject(json);
        JSONArray dishes=root.getJSONArray("dishes"), trash=root.optJSONArray("trash");
        if(trash!=null)for(int i=0;i<trash.length();i++)dishes.put(trash.getJSONObject(i));
        Set<String> names=new HashSet<>();
        for(int i=0;i<dishes.length();i++){
            String name=dishes.getJSONObject(i).optString("pic");
            if(photoName(name))names.add(name);
        }
        return names;
    }
    long bytes(Set<String> names)throws IOException{
        long total=0;
        for(String n:names){
            File f=new File(images,n);
            if(!f.isFile())throw new IOException();
            total+=f.length();
        }
        return total;
    }
    void sweep(Set<String> names){
        File[] files=images.listFiles();
        if(files!=null)for(File f:files)if(!f.getName().equals(pending)&&!names.contains(f.getName()))f.delete();
    }
    long copy(InputStream in,OutputStream out,long limit)throws IOException{
        byte[] b=new byte[65536];int n;long count=0;
        while((n=in.read(b))!=-1){
            count+=n;if(count>limit)throw new IOException();
            out.write(b,0,n);
        }
        return count;
    }
    String put(InputStream in,String expected,long limit)throws Exception{
        MessageDigest hash=MessageDigest.getInstance("SHA-256");
        File tmp=File.createTempFile("img",".tmp",images);
        try{
            try(FileOutputStream out=new FileOutputStream(tmp)){
                copy(new DigestInputStream(in,hash),out,limit);
            }
            String name=String.format(Locale.ROOT,"%064x",new java.math.BigInteger(1,hash.digest()))+".jpg";
            if(expected!=null&&!expected.equals(name))throw new IOException();
            File dest=new File(images,name);
            if(!dest.exists()&&!tmp.renameTo(dest))throw new IOException();
            return name;
        }finally{tmp.delete();}
    }
    void exportZip(Uri uri)throws Exception{
        byte[] data=read();
        Set<String> names=refs(new String(data,StandardCharsets.UTF_8));
        try(ZipOutputStream z=new ZipOutputStream(getContentResolver().openOutputStream(uri,"wt"))){
            z.putNextEntry(new ZipEntry("menu.json"));z.write(data);z.closeEntry();
            for(String name:names){
                z.putNextEntry(new ZipEntry(name));
                try(InputStream in=new FileInputStream(new File(images,name))){copy(in,z,Long.MAX_VALUE);}
                z.closeEntry();
            }
        }
    }
    void importZip(Uri uri)throws Exception{
        try(ZipInputStream z=new ZipInputStream(getContentResolver().openInputStream(uri))){
            if(!"menu.json".equals(z.getNextEntry().getName()))throw new IOException();
            ByteArrayOutputStream out=new ByteArrayOutputStream();
            copy(z,out,META_LIMIT);
            String json=out.toString("UTF-8");
            Set<String> names=refs(json);
            int mb=new JSONObject(json).optInt("capacity",1024);
            if(mb<0||mb>65536)throw new IOException();
            long left=mb==0?Long.MAX_VALUE:mb*1048576L;
            while(!names.isEmpty()){
                String name=z.getNextEntry().getName();
                if(!names.remove(name))throw new IOException();
                put(z,name,left);
                left-=new File(images,name).length();
            }
            importing=true;
            runOnUiThread(()->web.evaluateJavascript("restore("+JSONObject.quote(json)+")",null));
        }
    }
    @Override protected void onNewIntent(Intent intent){
        super.onNewIntent(intent);
        places.receive(intent);
    }
    @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] grants){
        super.onRequestPermissionsResult(code,permissions,grants);
        if(code==Places.LOCATION)places.start();
    }
    @Override protected void onStop(){places.background();super.onStop();}
    @Override protected void onDestroy(){places.stop();super.onDestroy();}
    class Store {
        @JavascriptInterface public void locate(int id){runOnUiThread(()->places.locate(id));}
        @JavascriptInterface public void cancelLocation(){runOnUiThread(()->places.stop());}
        @JavascriptInterface public void openMap(String dest){runOnUiThread(()->places.openMap(dest));}
        @JavascriptInterface public void expandShare(int seq,String text){places.expand(seq,text);}
        @JavascriptInterface public boolean setting(int i){return updates.setting(i);}
        @JavascriptInterface public void configure(int i,boolean b){updates.configure(i,b);}
        @JavascriptInterface public void check(boolean manual){updates.check(manual);}
        @JavascriptInterface public long lastCheck(){return updates.last();}
        @JavascriptInterface public void cancelPhoto(){pending=null;discard();}
        @JavascriptInterface public void selectOriginal(){runOnUiThread(()->pick(4));}
        @JavascriptInterface public void clean(){
            runOnUiThread(()->web.clearCache(true));
            pending=null;discard();updates.clean();tell("已清理临时文件");
        }
        @JavascriptInterface public void link(int index){
            String url="https://github.com/zdzzsc"+(index==0?"":index==1?"/MealTime":"/MealTime/issues");
            runOnUiThread(()->{
                try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(url)));}
                catch(Exception e){tell("未找到浏览器");}
            });
        }
        @JavascriptInterface public long size(int i){
            try{byte[] b=read();return i==1?b.length:bytes(refs(new String(b,StandardCharsets.UTF_8)));}
            catch(Exception e){return 0;}
        }
        @JavascriptInterface public void discard(){
            synchronized(ioLock){
                importing=false;
                try{sweep(refs(load()));}catch(Exception ignored){}
            }
        }
        @JavascriptInterface public String storePhoto(String data){
            synchronized(ioLock){
                try{return put(new ByteArrayInputStream(android.util.Base64.decode(data,0)),null,8388608);}
                catch(Exception e){return "";}
            }
        }

        @JavascriptInterface public String load(){
            try{return new String(read(),StandardCharsets.UTF_8);}
            catch(FileNotFoundException e){return "";}
            catch(Exception e){return "!";}
        }
        @JavascriptInterface public boolean save(String s){
            synchronized(ioLock){
                byte[] data=s.getBytes(StandardCharsets.UTF_8);
                
                Set<String> names;
                try{
                    names=refs(s);
                    JSONObject obj=new JSONObject(s);
                    long cap=obj.getLong("capacity"),meta=obj.getLong("dataCap"),used=bytes(names);
                    if(cap<0||cap>65536||meta<0||meta>65536||(cap>0&&used>cap*1048576L)||(meta>0&&data.length>meta*1048576L))return false;
                    database.write(obj);
                    if(pending!=null&&names.contains(pending))pending=null;
                    if(!importing)sweep(names);
                    return true;
                }catch(Exception e){return false;}
            }
        }
        @JavascriptInterface public void exportStats(String data,String type){
            try{
                boolean png="png".equals(type);
                if(!png&&!"csv".equals(type))return;
                byte[] bytes=png?android.util.Base64.decode(data.substring(data.indexOf(',')+1),android.util.Base64.DEFAULT):data.getBytes(StandardCharsets.UTF_8);
                runOnUiThread(()->{pendingExport=bytes;pick(png?6:5);});
            }catch(Exception e){tell("无法生成导出文件");}
        }
        @JavascriptInterface public void backup(boolean restore){runOnUiThread(()->pick(restore?2:1));}
    }
    void pick(int code){
        Intent i=new Intent(code==1||code==5||code==6?Intent.ACTION_CREATE_DOCUMENT:Intent.ACTION_OPEN_DOCUMENT);
        i.addCategory(Intent.CATEGORY_OPENABLE);
        i.setType(code==5?"text/csv":code==6?"image/png":code>=3?"image/*":code==2?"*/*":"application/zip");
        if(code==5||code==6)i.putExtra(Intent.EXTRA_TITLE,code==5?"饮食统计.csv":"饮食报告.png");
        if(code==1)i.putExtra(Intent.EXTRA_TITLE,"今日食光.zip");
        try{startActivityForResult(i,code);}catch(Exception e){
            if(code==3&&photo!=null){photo.onReceiveValue(null);photo=null;}
            tell("无法打开文件选择器");
        }
    }
    void tell(String s){runOnUiThread(()->Toast.makeText(this,s,Toast.LENGTH_LONG).show());}
    protected void onActivityResult(int code,int result,Intent data){
        super.onActivityResult(code,result,data);
        Uri uri=result==RESULT_OK&&data!=null?data.getData():null;
        if(code==3){
            if(photo!=null)photo.onReceiveValue(uri==null?null:new Uri[]{uri});
            photo=null;return;
        }
        if(code==5||code==6){
            byte[] dataBytes=pendingExport;
            pendingExport=null;
            if(uri==null)return;
            if(dataBytes==null){tell("请重新导出");return;}
            new Thread(()->{
                try(OutputStream out=getContentResolver().openOutputStream(uri,"wt")){
                    out.write(dataBytes);
                }catch(Exception e){tell("导出失败，请检查存储空间");return;}
                tell("导出成功");
            }).start();
            return;
        }
        if(uri==null)return;
        new Thread(()->{
            try{
                synchronized(ioLock){
                    if(code==4){
                        String name;
                        try(InputStream in=getContentResolver().openInputStream(uri)){
                            JSONObject current=new JSONObject(new Store().load());
                            long cap=current.getLong("capacity");
                            name=put(in,null,cap==0?Long.MAX_VALUE:cap*1048576L);
                            Set<String> names=refs(current.toString());
                            names.add(name);
                            if(cap>0&&bytes(names)>cap*1048576L)throw new IOException();
                            android.graphics.BitmapFactory.Options op=new android.graphics.BitmapFactory.Options();
                            op.inJustDecodeBounds=true;
                            android.graphics.BitmapFactory.decodeFile(new File(images,name).getPath(),op);
                            if(op.outWidth<=0)throw new IOException();
                            pending=name;
                        }
                        runOnUiThread(()->web.evaluateJavascript("originalReady('"+name+"')",null));
                    }else if(code==1){exportZip(uri);tell("备份已保存");}
                    else importZip(uri);
                }
            }catch(Exception e){new Store().discard();tell("操作失败，请检查文件和存储空间");}
        }).start();
    }
    public void onBackPressed(){web.evaluateJavascript("back()",r->{if(!"true".equals(r))finish();});}
    protected void onResume(){super.onResume();if(updates!=null)updates.check(false);if(web!=null)web.evaluateJavascript("window.tick && tick()",null);}
}