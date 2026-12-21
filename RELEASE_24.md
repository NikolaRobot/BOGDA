# BOGDA 24 beta

В этой версии появилась доска «Вместе». Инструкции и ограничения приведены в ПРОЧТИ_МЕНЯ.txt.

Для запуска из исходников выполните в папке server команды npm ci и node app.mjs local под Node.js 24. По умолчанию этот режим использует server/data. FAMILY.cmd задаёт другую папку данных. Не смешивайте профили. Для независимой семьи есть команда node app.mjs create. Для резервной копии используйте node app.mjs backup с тем же BOGDA_DATA.

Проверки в Linux, Chromium 138 и Playwright на тестовых данных прошли для smoke.py, migrate.py с HTML v23, ical.py, studio.py, life.py, release.py и network.py. В сетевом тесте используются виртуальные ключи доступа. Реальные устройства, уведомления ОС и сборки Windows, Android и iOS не проверены. Для повторного запуска тестов установите зависимости из корневого package.json и Python Playwright, задайте переменную BROWSER с путём к Chromium headless shell. После правок личного ежедневника выполните python build.py.
