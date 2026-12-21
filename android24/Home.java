package ru.bogdanov.bogda;
import android.app.Activity;
import android.os.Bundle;
import android.net.Uri;
import android.content.Intent;
import android.webkit.*;
import android.widget.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

public final class Home extends Activity {
 private WebView web;
 private String pending;
 private static final String HOME="https://appassets.androidplatform.net/index.html";
 private void note(String text){Toast.makeText(this,text,Toast.LENGTH_LONG).show();}
 @Override public void onCreate(Bundle b){
  super.onCreate(b);
  web=new WebView(this);
  if(android.os.Build.VERSION.SDK_INT>=35)web.setOnApplyWindowInsetsListener((v,i)->{
   android.graphics.Insets in=i.getInsets(android.view.WindowInsets.Type.systemBars()|android.view.WindowInsets.Type.displayCutout()|android.view.WindowInsets.Type.ime());
   v.setPadding(in.left,in.top,in.right,in.bottom);return i;});
  setContentView(web);
  WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);
  s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setBlockNetworkLoads(true);
  web.setWebChromeClient(new WebChromeClient());
  web.setWebViewClient(new WebViewClient(){
   @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return !HOME.equals(r.getUrl().toString());}
   @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
    if(HOME.equals(r.getUrl().toString())&&r.isForMainFrame())try{
     return new WebResourceResponse("text/html","UTF-8",getAssets().open("index.html"));
    }catch(IOException ignored){}
    return new WebResourceResponse("text/plain","UTF-8",new ByteArrayInputStream(new byte[0]));
   }
  });
  web.addJavascriptInterface(new Bridge(),"FamilyFiles");
  try{web.loadDataWithBaseURL(HOME,read(getAssets().open("index.html"),2000000),"text/html","UTF-8",HOME);}
  catch(Exception e){note("Не удалось открыть ежедневник");}
 }
 private String read(InputStream input,int max)throws IOException{
  try(InputStream in=input;ByteArrayOutputStream bytes=new ByteArrayOutputStream()){
   byte[] buf=new byte[8192];int n;
   while((n=in.read(buf))!=-1){if(bytes.size()+n>max)throw new IOException();bytes.write(buf,0,n);}
   return bytes.toString("UTF-8");
  }
 }
 public final class Bridge{
  @JavascriptInterface public void postMessage(String data){runOnUiThread(()->{
   try{
    if(data.equals("ical")||data.equals("restore")){
     startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"),data.equals("ical")?2:1);return;
    }
    JSONObject obj=new JSONObject(data);
    if(obj.optString("action").equals("external")){
     Uri u=Uri.parse(obj.getString("url"));
     if(!"https".equals(u.getScheme())||u.getHost()==null||u.getUserInfo()!=null)return;
     startActivity(new Intent(Intent.ACTION_VIEW,u).addCategory(Intent.CATEGORY_BROWSABLE));return;
    }
    pending=obj.getString("raw");String name=obj.getString("name");
    startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(name.endsWith(".ics")?"text/calendar":"application/json").putExtra(Intent.EXTRA_TITLE,name),3);
   }catch(Exception e){pending=null;note("Действие недоступно");}
  });}
 }
 @Override protected void onActivityResult(int code,int result,Intent i){
  super.onActivityResult(code,result,i);
  try{
   if(result!=RESULT_OK||i==null||i.getData()==null)return;
   Uri u=i.getData();if(!"content".equals(u.getScheme()))return;
   if(code==3){
    if(pending==null)throw new IOException();
    try(OutputStream out=getContentResolver().openOutputStream(u,"wt")){out.write(pending.getBytes(StandardCharsets.UTF_8));}
    note("Файл сохранён");
   }else if(code==1||code==2){
    String text=read(getContentResolver().openInputStream(u),code==1?6000000:1000000);
    web.evaluateJavascript((code==1?"restore(":"importCalendar(")+JSONObject.quote(text)+")",null);
   }
  }catch(Exception e){note("Проверьте файл и повторите действие");}finally{pending=null;}
 }
 @Override public void onBackPressed(){
  web.evaluateJavascript("(()=>{if(modal.open){act('close');return true}if(db&&view!==0){act('page:0');return true}return false})()",result->{if(!"true".equals(result))moveTaskToBack(true);});
 }
 @Override protected void onDestroy(){web.destroy();super.onDestroy();}
}
