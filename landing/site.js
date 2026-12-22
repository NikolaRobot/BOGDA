const day = document.querySelector('#day')
day.addEventListener('change', () => {
  const count = day.querySelectorAll(':checked').length
  const total = day.querySelectorAll('input').length
  day.querySelector('progress').value = count
  day.querySelector('output').textContent = count + ' из ' + total
  day.querySelector('#hint').textContent = count === total
    ? 'Всё готово. Вечер свободен!'
    : 'Отметьте дело, чтобы увидеть прогресс.'
})

const origin = window.BOGDA_FAMILY_ORIGIN
if (/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}$/i.test(origin)) {
  const link = document.querySelector('#open-family')
  link.href = origin + '/family'
  link.hidden = false
  document.querySelector('#no-board').hidden = true
}
const scenes = [
 ['Связать дела','Сначала согласуйте маршрут поездки. Как только маршрут готов, откроется следующий шаг — покупка билетов.'],
 ['Развести встречи','Найдите пересечение в расписании и перенесите встречу на свободное время.'],
 ['Пополнить запасы','Отметьте покупку, укажите количество и перенесите продукт в домашние запасы.'],
 ['Подготовить список','Выберите покупки для семьи и проверьте, что увидят близкие. В песочнице отправки нет.']
]
const lesson = document.querySelector('#lesson')
for (const [i,[label,detail]] of scenes.entries()) {
  const button = document.createElement('button')
  button.type = 'button'
  button.textContent = (i+1) + '. ' + label
  button.setAttribute('aria-controls','lesson')
  button.setAttribute('aria-pressed',String(i===0))
  button.addEventListener('click',()=>{
    for(const b of document.querySelectorAll('#levels button'))b.setAttribute('aria-pressed',String(b===button))
    lesson.textContent=detail
  })
  document.querySelector('#levels').append(button)
  if(!i)lesson.textContent=detail
}
