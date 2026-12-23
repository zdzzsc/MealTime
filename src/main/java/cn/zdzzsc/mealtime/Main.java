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
    AtomicFile file;
    
    ValueCallback<Uri[]> photo;
    public void onCreate(Bundle b){
        super.onCreate(b);
        file=new AtomicFile(new File(getFilesDir(),"menu.json"));
        images=new File(getFilesDir(),"photos");
        images.mkdirs();
        web=new WebView(this);
        setContentView(web);
        getWindow().setStatusBarColor(0xff40572e);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setAllowContentAccess(false);
        web.setWebViewClient(new WebViewClient(){
            public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
                Uri u=r.getUrl();
                if("photos.local".equals(u.getHost())){
                    String name=u.getLastPathSegment();
                    try{if(name!=null&&photoName(name))return new WebResourceResponse("image/jpeg",null,new FileInputStream(new File(images,name)));}
                    catch(Exception ignored){}
                    return new WebResourceResponse("text/plain","UTF-8",null);
                }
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
    synchronized byte[] read() throws IOException {return file.readFully();}
    File images;
    final Object ioLock=new Object();
    volatile boolean importing=false;
    static final int META_LIMIT=40*1024*1024;
    static boolean photoName(String name){return name.matches("[0-9a-f]{64}[.]jpg");}
    Set<String> refs(String json)throws Exception{
        JSONArray dishes=new JSONObject(json).getJSONArray("dishes");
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
        if(files!=null)for(File f:files)if(!names.contains(f.getName()))f.delete();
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
                copy(new DigestInputStream(in,hash),out,Math.min(limit,8L*1024*1024));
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
            if(mb<1||mb>65536)throw new IOException();
            long left=mb*1048576L-out.size();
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
    class Store {
        @JavascriptInterface public void github(){
            runOnUiThread(()->{
                try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse("https://github.com/zdzzsc/MealTime")));}
                catch(Exception e){tell("未找到浏览器");}
            });
        }
        @JavascriptInterface public long usage(){
            try{byte[] b=read();return b.length+bytes(refs(new String(b,StandardCharsets.UTF_8)));}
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
            catch(IOException e){return "!";}
        }
        @JavascriptInterface public boolean save(String s){
            synchronized(ioLock){
                byte[] data=s.getBytes(StandardCharsets.UTF_8);
                if(data.length>META_LIMIT)return false;
                Set<String> names;
                try{
                    names=refs(s);
                    long cap=new JSONObject(s).getLong("capacity");
                    if(cap<1||cap>65536||bytes(names)+data.length>cap*1048576L)return false;
                }catch(Exception e){return false;}
                FileOutputStream out=null;
                try{
                    out=file.startWrite();
                    out.write(data);
                    file.finishWrite(out);if(!importing)sweep(names);
                    return true;
                }catch(IOException e){file.failWrite(out);return false;}
            }
        }
        @JavascriptInterface public void backup(boolean restore){runOnUiThread(()->pick(restore?2:1));}
    }
    void pick(int code){
        Intent i=new Intent(code==1?Intent.ACTION_CREATE_DOCUMENT:Intent.ACTION_OPEN_DOCUMENT);
        i.addCategory(Intent.CATEGORY_OPENABLE);
        i.setType(code==3?"image/*":code==2?"*/*":"application/zip");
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
        if(uri==null)return;
        new Thread(()->{
            try{
                synchronized(ioLock){
                    if(code==1){exportZip(uri);tell("备份已保存");}
                    else importZip(uri);
                }
            }catch(Exception e){new Store().discard();tell("操作失败，请检查文件和存储空间");}
        }).start();
    }
    public void onBackPressed(){web.evaluateJavascript("back()",r->{if(!"true".equals(r))finish();});}
    protected void onResume(){super.onResume();if(web!=null)web.evaluateJavascript("window.tick && tick()",null);}
}
