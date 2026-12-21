"""Generate platform files without running flutter create over the sources."""
import os,shutil,subprocess,tempfile,plistlib
from pathlib import Path
root=Path(__file__).resolve().parent
with tempfile.TemporaryDirectory() as tmp:
    dst=Path(tmp)/'family20'
    subprocess.run([shutil.which('flutter') or 'flutter','create','--platforms=android,ios','--no-pub',str(dst)],check=True)
    for platform in ('android','ios'):
        if (root/platform).exists():
            print('Keeping existing',platform)
            continue
        if platform=='android':
            d=dst/'android/app/src/main'
            manifest=d/'AndroidManifest.xml'
            s=manifest.read_text(encoding='utf8').replace('<application','<uses-permission android:name="android.permission.INTERNET"/>\n    <application android:networkSecurityConfig="@xml/network_security_config"',1)
            manifest.write_text(s.replace('android:label="family20"','android:label="BOGDA"'),encoding='utf8')
            xml=d/'res/xml'
            xml.mkdir(exist_ok=True)
            (xml/'network_security_config.xml').write_text('<network-security-config><base-config cleartextTrafficPermitted="false"/><domain-config cleartextTrafficPermitted="true"><domain>127.0.0.1</domain></domain-config></network-security-config>')
            for f in (dst/'android/app').glob('build.gradle*'):
                s=f.read_text().replace('minSdk = flutter.minSdkVersion','minSdk = maxOf(24, flutter.minSdkVersion)' if f.suffix=='.kts' else 'minSdk = Math.max(24, flutter.minSdkVersion)')
                f.write_text(s)
            (dst/'android/local.properties').unlink(missing_ok=True)
        else:
            f=dst/'ios/Runner/Info.plist'
            settings=plistlib.loads(f.read_bytes())
            settings['NSAppTransportSecurity']={'NSAllowsLocalNetworking':True}
            settings['CFBundleDisplayName']='BOGDA'
            f.write_bytes(plistlib.dumps(settings))
        shutil.copytree(dst/platform,root/platform)
