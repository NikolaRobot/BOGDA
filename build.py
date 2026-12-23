from pathlib import Path
import base64,hashlib
root=Path(__file__).resolve().parent
def read(p):return (root/p).read_text(encoding='utf8')
def write(p,s):(root/p).write_bytes(s.encode())
def b64(b):return base64.b64encode(b).decode()
def digest(s):return b64(hashlib.sha256(s.encode()).digest())
def svg(p):return 'data:image/svg+xml;base64,'+b64((root/p).read_bytes())
css=read('design/theme.css').replace('url("ICON")','url("'+svg('design/icon.svg')+'")').replace('url("BAY")','var(--bay)')
css+='\n'+read('design/studio.css').replace('url("BAY")','var(--bay)')
for lang in ('latin','cyrillic'):
 css=css.replace('@'+lang+'@','data:font/woff2;base64,'+b64((root/('design/fonts/onest-'+lang+'-wght-normal.woff2')).read_bytes()))
css+=read('design/scenarios.css')+read('design/week.css')+read('design/personal.css')+read('design/year.css')
page=read('src/base.html').replace('</style>',':root{--bay:url("'+('data:image/webp;base64,'+b64((root/'design/sunset.webp').read_bytes()))+'")}\n'+css+'</style>')
js="const skinLabels="+read("src/labels.json")+",routines="+read("src/routines.json")+";\n"+'\n'.join(read('src/'+p+'.js') for p in ['store','views','actions','planner','life','scenarios','concierge','handoff','week','messages','install','guide','studio','calendar_import','quick','personal','year','cloud'])
js+="\n"+read("server/balance.mjs").replace("export function propose","function propose")+"\n"+read("src/balance.js")
page+= '\n'+js+'\n</script></html>'
script=page.split('<script>')[1].split('</script>')[0]
page=page.replace("script-src 'unsafe-inline'", "script-src 'sha256-"+digest(script)+"'; worker-src 'self'; manifest-src 'self'; object-src 'none'")
for path in ('START.html','mobile/assets/index.html'):write(path,page)
web=page.replace('<title>', '<meta name="description" content="Семейный ежедневник BOGDA. Календарь, планы и покупки на вашем устройстве."><link rel="manifest" href="./manifest.webmanifest"><meta name="theme-color" content="#211439"><link rel="apple-touch-icon" href="./icon-192.png"><title>')
import os,re
family=os.getenv('FAMILY_HOST','')
if family:
 if not re.fullmatch(r'[a-z0-9.-]+\.[a-z]{2,}',family): raise ValueError('Invalid FAMILY_HOST')
 web=web.replace('<title>',f'<meta name="family-origin" content="https://{family}"><title>')
write('web/index.html',web)
version=hashlib.sha256(b''.join((root/p).read_bytes() for p in ['web/index.html','web/manifest.webmanifest','web/icon-192.png','web/icon-512.png','src/sw.template'])).hexdigest()[:18]
write('web/sw.js',read('src/sw.template').replace('VERSION',version))
