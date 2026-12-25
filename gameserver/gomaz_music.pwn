// Фильтрскрипт аудиосистемы. Нужен плагин mysql R41.
// Команды: /music - список треков, /stopmusic - выключить
#include <a_samp>
#include <a_mysql>

// ВПИШИТЕ ДАННЫЕ ИЗ ПАНЕЛИ ХОСТИНГА
#define DB_HOST "127.0.0.1"
#define DB_USER "user"
#define DB_PASS "password"
#define DB_BASE "database"

#define DIALOG_MUSIC 31700
#define MAX_TRACKS 20

new MySQL:g_db;
new g_tracks[MAX_PLAYERS][MAX_TRACKS];

public OnFilterScriptInit()
{
    g_db = mysql_connect(DB_HOST, DB_USER, DB_PASS, DB_BASE);
    if (mysql_errno(g_db) != 0) print("[music] нет подключения к MySQL");
    else
    {
        mysql_set_charset("cp1251", g_db);
        print("[music] MySQL подключена");
    }
    return 1;
}

public OnFilterScriptExit()
{
    mysql_close(g_db);
    return 1;
}

public OnPlayerCommandText(playerid, cmdtext[])
{
    if (!strcmp(cmdtext, "/music", true))
    {
        mysql_tquery(g_db, "SELECT id, title FROM gomaz_music ORDER BY id DESC LIMIT 20", "OnMusicList", "d", playerid);
        return 1;
    }
    if (!strcmp(cmdtext, "/stopmusic", true))
    {
        StopAudioStreamForPlayer(playerid);
        return 1;
    }
    return 0;
}

forward OnMusicList(playerid);
public OnMusicList(playerid)
{
    if (!IsPlayerConnected(playerid)) return 1;
    new rows, list[MAX_TRACKS * 66], title[65];
    cache_get_row_count(rows);
    if (rows == 0) return SendClientMessage(playerid, -1, "Треков пока нет.");
    for (new i = 0; i < rows && i < MAX_TRACKS; i++)
    {
        cache_get_value_name_int(i, "id", g_tracks[playerid][i]);
        cache_get_value_name(i, "title", title);
        for (new j = 0; title[j] != '\0'; j++)
            if (title[j] >= 0 && title[j] < 32) title[j] = ' ';
        strcat(list, title);
        strcat(list, "\n");
    }
    ShowPlayerDialog(playerid, DIALOG_MUSIC, DIALOG_STYLE_LIST, "Аудиосистема", list, "Играть", "Закрыть");
    return 1;
}

public OnDialogResponse(playerid, dialogid, response, listitem, inputtext[])
{
    if (dialogid != DIALOG_MUSIC) return 0;
    if (response && listitem >= 0 && listitem < MAX_TRACKS)
    {
        new query[96];
        format(query, sizeof query, "SELECT url FROM gomaz_music WHERE id = %d", g_tracks[playerid][listitem]);
        mysql_tquery(g_db, query, "OnMusicPlay", "d", playerid);
    }
    return 1;
}

forward OnMusicPlay(playerid);
public OnMusicPlay(playerid)
{
    new rows, url[256];
    cache_get_row_count(rows);
    if (!IsPlayerConnected(playerid) || rows == 0) return 1;
    cache_get_value_name(0, "url", url);
    PlayAudioStreamForPlayer(playerid, url);
    return 1;
}
