# Cumuni

Личный сайт на Cloudflare Pages. Главная показывает текущий или последний трек, а music.html — статистику Last.fm.

## Музыка из Spotify

1. На https://www.last.fm/settings/applications подключи Spotify Scrobbling к своему аккаунту Spotify.
2. Включи трек и проверь, что он появился в профиле Last.fm.
3. В настройках проекта Cloudflare Pages задай секрет LASTFM_KEY (API key с https://www.last.fm/api/account/create). Профиль kkddoo указан в lib/music-profile.js.
4. После изменения переменных запусти новый деплой. На главной трек обновляется каждые 30 секунд. Нажатие открывает поиск композиции в Spotify.

Виджет отражает историю подключённого профиля Last.fm, включая другие источники, если они подключены.

Для «Моего выбора» задай PICK_ARTIST, PICK_TITLE и необязательную подпись PICK_NOTE в Cloudflare Pages и запусти деплой. По умолчанию карточка показывает последний любимый трек Last.fm. Недельный итог сравнивает два последних завершённых недельных чарта Last.fm.
