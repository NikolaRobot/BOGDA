// Best-effort guard, not an anonymizer. Reject instead of silently editing the prompt.
export function restrictedText(value){
 const s=value.normalize('NFKC').replace(/[\u200b-\u200f\ufeff]/g,'')
 return /[\w.+-]+@[^\s@]+\.|https?:\/\/|(?:\+?\d[ ()-]*){10,}|(?:пароль|код доступа|код из смс|токен|паспорт|снилс|диагноз|улица|квартира|подъезд|школа\s*№|секретный ключ|password|bearer)\s*[:=№\s]/iu.test(s)
}
