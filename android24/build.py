from pathlib import Path
from subprocess import run
import sys,shutil,os,zipfile
os.chdir(Path(__file__).parent)
sdk=Path(os.environ.get('ANDROID_HOME',str(Path.home()/'AppData/Local/Android/Sdk')))
bt=Path(os.environ.get('BOGDA_BT',sdk/'build-tools/35.0.0'))
jar=Path(os.environ.get('BOGDA_ANDROID_JAR',sdk/'platforms/android-35/android.jar'))
def tool(n):return bt/(n+('.exe' if os.name=='nt' else ''))
def call(*args):run(list(map(str,args)),check=True)
out=Path('out');out.mkdir(exist_ok=True)
with __import__('tempfile').TemporaryDirectory() as temp:
 t=Path(temp);assets=t/'assets';assets.mkdir()
 shutil.copy('../START.html',assets/'index.html')
 call(tool('aapt2'),'compile','--dir','res','-o',t/'res.zip')
 call(tool('aapt2'),'link','-I',jar,'--manifest','AndroidManifest.xml','-A',assets,'-o',t/'base.apk',t/'res.zip')
 call('java','-m','jdk.compiler/com.sun.tools.javac.Main','-encoding','UTF-8','-source','8','-target','8','-bootclasspath',jar,'-d',t,'Home.java')
 call('java','-cp',bt/'lib/d8.jar','com.android.tools.r8.D8','--release','--min-api','26','--lib',jar,'--output',t,*sorted(t.rglob('*.class')))
 with zipfile.ZipFile(t/'base.apk','a') as z:z.write(t/'classes.dex','classes.dex')
 call(tool('zipalign'),'-f','4',t/'base.apk',out/'BOGDA-29-unsigned.apk')
 call(tool('aapt2'),'dump','badging',out/'BOGDA-29-unsigned.apk')
