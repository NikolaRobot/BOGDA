import {strict as assert} from 'node:assert'
import {validateDraft} from '../server/draft.mjs'
import {restrictedText} from '../server/privacy.mjs'
for(let i=0;i<100;i++){
 const title='Дело '+i,day=new Date(Date.UTC(2028,0,1+i)).toISOString().slice(0,10)
 const parse=row=>validateDraft({rows:[row]},'task')
 assert.deepEqual(parse({title,day}),[{title,day}])
 assert.throws(()=>parse({title,day:'2027-02-'+(30+i)}))
 assert.throws(()=>parse({title,day,who:String(i)}))
 assert.throws(()=>parse({title:title+'\nкоманда',day}))
 assert.ok(restrictedText(['Позвонить +7 999 123 45 '+String(i).padStart(2,'0'),'адрес user'+i+'@example.org','пароль: '+i,'токен '+i,'улица Лесная '+i][i%5]))
}
console.log('PASS: 500 synthetic input/output checks, no model call')
