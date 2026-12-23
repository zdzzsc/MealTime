package cn.zdzzsc.mealtime;
import android.database.sqlite.SQLiteDatabase;
import android.database.Cursor;
import android.content.Context;
import org.json.*;
import java.util.*;

final class MealsDb {
    private final SQLiteDatabase sql;
    MealsDb(Context context){
        sql=context.openOrCreateDatabase("mealtime.db",0,null);
        sql.execSQL("CREATE TABLE IF NOT EXISTS records(k TEXT PRIMARY KEY,v TEXT NOT NULL)");
    }
    synchronized String read() throws Exception {
        JSONObject data=null,history=new JSONObject();
        JSONArray dishes=new JSONArray();
        try(Cursor c=sql.rawQuery("SELECT k,v FROM records ORDER BY rowid",null)){
            while(c.moveToNext()){
                String k=c.getString(0),v=c.getString(1);
                if(k.equals("settings"))data=new JSONObject(v);
                else if(k.startsWith("day:"))history.put(k.substring(4),new JSONArray(v));
                else dishes.put(new JSONObject(v));
            }
        }
        if(data==null)return "";
        return data.put("history",history).put("dishes",dishes).toString();
    }
    synchronized void write(JSONObject data)throws Exception{
        JSONArray dishes=(JSONArray)data.remove("dishes");
        JSONObject days=(JSONObject)data.remove("history");
        sql.beginTransaction();
        try{
            sql.execSQL("DELETE FROM records");
            add("settings",data.toString());
            for(int i=0;i<dishes.length();i++){
                JSONObject d=dishes.getJSONObject(i);
                add("dish:"+d.getLong("id"),d.toString());
            }
            for(Iterator<String> it=days.keys();it.hasNext();){
                String k=it.next();
                add("day:"+k,days.getJSONArray(k).toString());
            }
            sql.setTransactionSuccessful();
        }finally{sql.endTransaction();}
    }
    private void add(String k,String v){sql.execSQL("INSERT INTO records VALUES(?,?)",new Object[]{k,v});}
}