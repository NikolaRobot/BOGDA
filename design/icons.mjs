import {Resvg} from '@resvg/resvg-js'
import {readFileSync,writeFileSync} from 'node:fs'
for(const width of [192,512])writeFileSync('web/icon-'+width+'.png',new Resvg(readFileSync('design/icon.svg'),{fitTo:{mode:'width',value:width}}).render().asPng())
