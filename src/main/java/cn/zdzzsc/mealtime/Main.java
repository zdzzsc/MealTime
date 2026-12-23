package cn.zdzzsc.mealtime;
import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.util.AtomicFile;
import android.webkit.*;
import android.widget.Toast;
import java.io.*;
import java.util.zip.*;
import java.nio.charset.StandardCharsets;

public class Main extends Activity {
    WebView web;
    AtomicFile file;
    static final int LIMIT=32*1024*1024;
    ValueCallback<Uri[]> photo;
    public void onCreate(Bundle b){
        super.onCreate(b);
        file=new AtomicFile(new File(getFilesDir(),"menu.json"));
        web=new WebView(this);
        setContentView(web);
        getWindow().setStatusBarColor(0xff40572e);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setAllowContentAccess(false);
        web.setWebViewClient(new WebViewClient(){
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
    class Store {
        @JavascriptInterface public String load(){
            try{return new String(read(),StandardCharsets.UTF_8);}
            catch(FileNotFoundException e){return "";}
            catch(IOException e){return "!";}
        }
        @JavascriptInterface public boolean save(String s){
            synchronized(Main.this){
                byte[] data=s.getBytes(StandardCharsets.UTF_8);
                if(data.length>LIMIT)return false;
                FileOutputStream out=null;
                try{
                    out=file.startWrite();
                    out.write(data);
                    file.finishWrite(out);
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
                if(code==1){
                    try(ZipOutputStream z=new ZipOutputStream(getContentResolver().openOutputStream(uri,"wt"))){
                        z.putNextEntry(new ZipEntry("menu.json"));z.write(read());z.closeEntry();
                    }
                    tell("备份已保存");
                }else{
                    try(ZipInputStream z=new ZipInputStream(getContentResolver().openInputStream(uri))){
                        if(!"menu.json".equals(z.getNextEntry().getName()))throw new IOException();
                        ByteArrayOutputStream out=new ByteArrayOutputStream();
                        byte[] buf=new byte[8192];int n;
                        while((n=z.read(buf))!=-1){
                            if(out.size()+n>LIMIT)throw new IOException();
                            out.write(buf,0,n);
                        }
                        String json=org.json.JSONObject.quote(out.toString("UTF-8"));
                        runOnUiThread(()->web.evaluateJavascript("restore("+json+")",null));
                    }
                }
            }catch(Exception e){tell("操作失败，请检查文件和存储空间");}
        }).start();
    }
    public void onBackPressed(){web.evaluateJavascript("back()",r->{if(!"true".equals(r))finish();});}
    protected void onResume(){super.onResume();if(web!=null)web.evaluateJavascript("window.tick && tick()",null);}
}
