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
